# Genera y valida las explicaciones de Ollama, con respaldo determinista.

import json
import logging
import os
import re
from urllib.error import URLError
from urllib.request import Request, urlopen

from app.schemas import (
    AllocationItem,
    ExplanationSections,
    FinancialHealth,
    FinancialProfileInput,
    ProjectionResult,
    RiskAssessment,
)


logger = logging.getLogger(__name__)


def _format_eur(value: float) -> str:
    return f"{value:,.2f}".replace(",", "_").replace(".", ",").replace("_", ".") + " €"


# Construye una explicación de respaldo a partir de los datos ya calculados.
def deterministic_sections(
    data: FinancialProfileInput,
    health: FinancialHealth,
    risk: RiskAssessment,
    allocation: list[AllocationItem],
    projection: ProjectionResult,
) -> ExplanationSections:
    allocation_text = ", ".join(f"{item.asset_class}: {item.weight:.0%}" for item in allocation)
    central = next(item for item in projection.scenarios if item.name == "central")
    return ExplanationSections(
        summary=(
            f"El perfil obtenido es {risk.profile}, con una puntuación de riesgo de "
            f"{risk.final_score}/100 y un horizonte de {data.horizon_years} años."
        ),
        health=(
            f"Tras reservar la inversión inicial, el fondo de emergencia cubre "
            f"{health.emergency_months.value:.1f} meses. El excedente mensual antes de invertir es "
            f"{_format_eur(health.monthly_cash_flow)}."
        ),
        risk=(
            f"La capacidad financiera se estima en {risk.capacity_score}/100 y la tolerancia declarada "
            f"en {risk.tolerance_score}/100. Se utiliza la menor de ambas para evitar asumir más riesgo del soportable."
        ),
        allocation=f"La distribución educativa resultante es: {allocation_text}.",
        next_step=(
            f"En el escenario central, el valor real estimado al final del horizonte es "
            f"{_format_eur(central.final_real_value)}. Conviene revisar el plan cuando cambien ingresos, gastos u objetivo."
        ),
    )


# Comprueba que la respuesta del modelo tiene la estructura y el contenido permitidos.
def _safe_llm_sections(raw: str) -> ExplanationSections | None:
    try:
        sections = ExplanationSections.model_validate(json.loads(raw))
    except (json.JSONDecodeError, ValueError):
        return None
    values = list(sections.model_dump().values())
    if any(re.search(r"[\d€$]", value) for value in values):
        return None
    if any(len(value.strip()) < 20 or len(value) > 600 for value in values):
        return None
    return sections


def _qualitative_text(value: str) -> str:
    """Elimina elementos cuantitativos antes de enviar un hecho al modelo de lenguaje."""
    cleaned = re.sub(r"[\d€$%]+", "", value)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" .,:;-")
    return cleaned or "objetivo personal indicado"


def explain_with_ollama(
    data: FinancialProfileInput,
    health: FinancialHealth,
    risk: RiskAssessment,
    allocation: list[AllocationItem],
    projection: ProjectionResult,
) -> tuple[ExplanationSections, str, str | None]:
    fallback = deterministic_sections(data, health, risk, allocation, projection)
    base_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
    model = os.getenv("OLLAMA_MODEL", "llama3.2:3b")
    timeout = float(os.getenv("OLLAMA_TIMEOUT_SECONDS", "240"))
    health_signals = []
    if health.savings_rate.status == "good":
        health_signals.append("capacidad de ahorro favorable")
    if health.debt_service_ratio.status == "good":
        health_signals.append("carga de deuda contenida")
    if health.emergency_months.status == "good":
        health_signals.append("colchón de emergencia adecuado")
    if not health_signals:
        health_signals.append("situación financiera que requiere revisión")
    facts = {
        "objective": _qualitative_text(data.objective),
        "horizon": "corto" if data.horizon_years < 5 else "medio" if data.horizon_years < 10 else "largo",
        "health_status": "requiere atención" if health.investment_blocked else "adecuada",
        "health_signals": health_signals,
        "risk_profile": risk.profile,
        "risk_balance": (
            "la capacidad financiera limita el nivel de riesgo recomendado"
            if risk.capacity_score < risk.tolerance_score
            else "la tolerancia declarada limita el nivel de riesgo recomendado"
            if risk.tolerance_score < risk.capacity_score
            else "capacidad y tolerancia están equilibradas"
        ),
        "allocation_classes": [item.asset_class for item in allocation],
        "target_outlook": (
            "sin objetivo cuantitativo"
            if projection.target_gap is None
            else "por encima del objetivo"
            if projection.target_gap >= 0
            else "por debajo del objetivo"
        ),
    }
    prompt = (
        "Actúas como capa de explicación de un prototipo académico de educación financiera. "
        "Devuelve exclusivamente JSON válido con las claves summary, health, risk, allocation y next_step. "
        "Escribe en español claro, prudente y cercano. Cada valor debe ser un párrafo breve. "
        "No uses cifras, dígitos, símbolos monetarios, markdown, productos concretos ni órdenes de compra o venta. "
        "Explica únicamente el significado de estos hechos ya calculados; no hagas cálculos ni inventes información. "
        "El objetivo indicado pertenece a la persona usuaria, no al prototipo. "
        "La capacidad y la tolerancia limitan el nivel de riesgo recomendado, no se limitan entre sí.\n"
        + json.dumps(facts, ensure_ascii=False)
    )
    # Se permite un segundo intento; si no hay una respuesta válida se usa el respaldo.
    for attempt in range(2):
        attempt_prompt = prompt
        if attempt:
            attempt_prompt += (
                "\nReintento de validación: comprueba que los cinco valores sean texto cualitativo, "
                "sin ningún número, porcentaje, moneda ni símbolo monetario."
            )
        payload = json.dumps(
            {
                "model": model,
                "prompt": attempt_prompt,
                "stream": False,
                "format": ExplanationSections.model_json_schema(),
                "keep_alive": "10m",
                "options": {"temperature": 0.0, "num_predict": 360},
            }
        ).encode()
        request = Request(f"{base_url}/api/generate", data=payload, headers={"Content-Type": "application/json"})
        try:
            with urlopen(request, timeout=timeout) as response:
                body = json.loads(response.read().decode())
                sections = _safe_llm_sections(str(body.get("response", "")).strip())
                if sections:
                    return sections, "ollama", model
                logger.warning("Ollama devolvió una explicación no válida en el intento %s", attempt + 1)
        except (URLError, TimeoutError, json.JSONDecodeError, OSError, ValueError) as exc:
            logger.warning("No se pudo usar Ollama en el intento %s: %s", attempt + 1, exc)
            break
    return fallback, "deterministic", None


def get_ollama_status() -> tuple[str, str]:
    base_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
    model = os.getenv("OLLAMA_MODEL", "llama3.2:3b")
    try:
        with urlopen(f"{base_url}/api/tags", timeout=3) as response:
            names = {item.get("name") for item in json.loads(response.read().decode()).get("models", [])}
            return ("ready" if model in names else "model_missing"), model
    except (URLError, TimeoutError, json.JSONDecodeError, OSError):
        return "unavailable", model
