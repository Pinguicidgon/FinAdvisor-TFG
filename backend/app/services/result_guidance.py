"""Explica un resultado existente sin volver a generar el análisis financiero.

Solo se envían a Ollama categorías cualitativas predefinidas, sin importes,
texto libre del usuario, explicaciones guardadas ni cálculos financieros.
"""

import json
import logging
import os
import re
from typing import Literal
from urllib.error import URLError
from urllib.request import Request, urlopen

from pydantic import BaseModel, ConfigDict

logger = logging.getLogger(__name__)


class ResultGuidanceRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    profile: Literal["conservative", "moderate", "dynamic", "aggressive"]
    risk_basis: Literal["capacity", "tolerance", "equal"]
    risk_limit: Literal["liquidity", "loss", "none"]
    cash_flow: Literal["nonpositive", "positive"]
    contribution: Literal["excessive", "affordable"]
    reserve: Literal["below_minimum", "below_reference", "adequate"]
    debt: Literal["high", "not_high"]
    goal: Literal["below", "reached", "missing"]


class ResultGuidanceSections(BaseModel):
    model_config = ConfigDict(extra="forbid")

    why: str
    next_step: str


class ResultGuidanceResponse(BaseModel):
    explanation: ResultGuidanceSections
    source: Literal["ollama", "deterministic"]


PROFILE_NAMES = {
    "conservative": "conservador",
    "moderate": "moderado",
    "dynamic": "dinámico",
    "aggressive": "agresivo",
}


def reference_text(facts: ResultGuidanceRequest) -> tuple[ResultGuidanceSections, list[str], list[str]]:
    """Construye la explicación de referencia y los términos que se comprobarán para el caso."""
    blockers: list[str] = []
    reviews: list[str] = []
    why_terms: list[str] = []
    review_terms: list[str] = []

    if facts.cash_flow == "nonpositive":
        blockers.append("no queda excedente mensual positivo")
        reviews.append("revisa ingresos, gastos y cuotas para recuperar un excedente positivo")
        why_terms.append("excedente")
        review_terms.append("excedente")
    if facts.contribution == "excessive":
        blockers.append("la aportación mensual supera el dinero disponible")
        reviews.append("simula una aportación que encaje en el excedente mensual")
        if not why_terms:
            why_terms.append("aportaci")
        if not review_terms:
            review_terms.append("aportaci")
    if facts.reserve == "below_minimum":
        blockers.append("el fondo de emergencia restante no alcanza el mínimo del simulador")
        reviews.append("compara una reserva mayor o una inversión inicial menor")
        if not why_terms:
            why_terms.append("reserv|fondo|colchón")
        if not review_terms:
            review_terms.append("reserv|fondo|colchón")
    elif facts.reserve == "below_reference":
        reviews.append("revisa el fondo de emergencia: cubre el mínimo, aunque no la referencia del simulador")
        if not review_terms:
            review_terms.append("reserv|fondo|colchón")
    if facts.debt == "high":
        reviews.append("compara el efecto de unas cuotas de deuda menores")
        if not review_terms:
            review_terms.append("deuda|cuota")

    profile = PROFILE_NAMES[facts.profile]
    if facts.risk_limit == "liquidity":
        reason = "; ".join(blockers) or "existe una restricción de liquidez"
        why = (
            f"El plan queda condicionado porque {reason}. Por eso el simulador limita el perfil a {profile}; "
            "no significa que tu situación sea necesariamente mala en todos los aspectos."
        )
        why_terms = [*why_terms, profile]
        if not reviews:
            reviews.append("revisa las alertas de liquidez antes de comparar otra simulación")
            review_terms = ["liquidez|alerta"]
    elif facts.risk_limit == "loss":
        why = (
            f"El perfil es {profile} porque el límite de pérdida temporal declarado restringe el riesgo "
            "calculado, aunque la capacidad o la tolerancia puedan ser mayores."
        )
        why_terms = [profile, "pérdida"]
    else:
        basis = {
            "capacity": "tu situación financiera permite asumir menos riesgo del que declaras tolerar",
            "tolerance": "la tolerancia declarada es más prudente que tu capacidad financiera",
            "equal": "la capacidad financiera y la tolerancia declarada coinciden",
        }[facts.risk_basis]
        why = f"El perfil es {profile} porque {basis}. El riesgo más alto no es necesariamente mejor."
        if facts.cash_flow == "positive" and facts.reserve == "adequate" and facts.contribution == "affordable":
            why += " El plan no presenta bloqueos de liquidez."
        why_terms = [profile, "capacidad|tolerancia|riesgo"]

    if facts.goal == "below":
        reviews.append("compara un horizonte, objetivo o aportación compatibles con el presupuesto: el escenario central no alcanza el objetivo")
        if not review_terms:
            review_terms.append("objetivo")
    elif facts.goal == "reached":
        reviews.append("revisa las hipótesis de la proyección, ya que el objetivo no está garantizado")
        if not review_terms:
            review_terms.append("objetivo|proyecci")
    if not reviews:
        reviews.append("revisa tus datos si tu situación cambia y compara distintos escenarios, sin intentar subir el perfil por sí solo")
        review_terms = ["escenario|perfil|datos"]

    next_step = "; ".join(reviews)
    next_step = next_step[0].upper() + next_step[1:] + "."
    if facts.goal == "below" and facts.risk_limit == "liquidity":
        next_step += " La proyección presupone el plan introducido, aunque hoy esté condicionado."
    return ResultGuidanceSections(why=why, next_step=next_step), why_terms, review_terms


def _safe_result_guidance(
    raw: str, why_terms: list[str], review_terms: list[str], facts: ResultGuidanceRequest
) -> ResultGuidanceSections | None:
    try:
        sections = ResultGuidanceSections.model_validate_json(raw)
    except ValueError:
        return None

    for value, required in ((sections.why, why_terms), (sections.next_step, review_terms)):
        text = value.strip()
        # Se rechazan cifras, formatos no permitidos y órdenes directas del modelo.
        if not 30 <= len(text) <= 460 or re.search(r"[\d€$£¥%\n\r<>*#]", text):
            return None
        # «No está garantizado» es una advertencia válida, no una promesa.
        caution_stripped = re.sub(
            r"\bno\s+(?:(?:se|está|están|es|son|puede|pueden)\s+)*(?:garantiz\w*|asegur\w*)\b",
            "", text, flags=re.I,
        )
        if re.search(r"\b(compra|vende|contrata|invierte|recomiendo|garantiz\w*|asegurad[oa]s?)\b", caution_stripped, re.I):
            return None
        if re.search(r"\b(cero|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|veinte|treinta|cuarenta|cincuenta|cien|ciento|mil|millón|millones)\b", text, re.I):
            return None
        if not all(re.search(term, text, re.I) for term in required):
            return None
        if facts.risk_limit == "liquidity" and re.search(
            r"\b(sin restricciones|plan (?:es )?viable|puedes invertir sin|no (?:hay|existen) (?:bloqueos|restricciones))\b",
            text, re.I,
        ):
            return None
    # Para las causas de bloqueo principales, se comprueba que la explicación
    # no contradiga el sentido de la restricción.
    why = sections.why
    if facts.risk_limit == "liquidity" and facts.contribution == "excessive" and facts.cash_flow == "positive":
        if not re.search(r"supera|excede|por encima|mayor|no (?:encaja|alcanza|cabe|permite)|insuficiente|déficit", why, re.I):
            return None
        if re.search(r"no (?:supera|excede)|aportaci[oó]n (?:es )?(?:adecuada|asequible|compatible)", why, re.I):
            return None
    if facts.risk_limit == "liquidity" and facts.reserve == "below_minimum":
        if re.search(r"(?:fondo|reserva|colchón)[^.]{0,40}(?:es suficiente|cumple el mínimo|cubre el mínimo)", why, re.I) and not re.search(r"no (?:es suficiente|cumple el mínimo|cubre el mínimo)", why, re.I):
            return None
    return ResultGuidanceSections(why=sections.why.strip(), next_step=sections.next_step.strip())


def explain_result_guidance(facts: ResultGuidanceRequest) -> ResultGuidanceResponse:
    fallback, why_terms, review_terms = reference_text(facts)
    # El modelo recibe conclusiones de referencia, no instrucciones externas ni texto libre del usuario.
    prompt = (
        "Eres la ayuda contextual de un simulador académico llamado FinAdvisor. "
        "Reformula las conclusiones de referencia en español natural, para alguien sin conocimientos financieros. "
        "Devuelve exclusivamente un JSON con las claves why y next_step. "
        "En why empieza por la causa principal; explica por qué se obtuvo el perfil. "
        "En next_step indica qué aspecto del cuestionario conviene revisar para comparar otra simulación. "
        "Usa párrafos breves, de una o dos frases por apartado. "
        "No inventes motivos, resultados, cifras ni números escritos con palabras. "
        "No incluyas símbolos monetarios, productos, órdenes de inversión ni promesas. "
        "Mantén el perfil y las restricciones tal como aparecen en la referencia; "
        "no confundas una proyección hipotética con dinero que el usuario puede aportar. "
        "La interfaz muestra los importes exactos por separado.\n"
        + json.dumps(fallback.model_dump(), ensure_ascii=False)
    )
    model = os.getenv("OLLAMA_MODEL", "llama3.2:3b")
    base_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
    request = Request(f"{base_url}/api/generate", data=json.dumps({
        "model": model,
        "prompt": prompt,
        "stream": False,
        "format": ResultGuidanceSections.model_json_schema(),
        "keep_alive": "10m",
        "options": {"temperature": 0.0, "num_predict": 220},
    }).encode(), headers={"Content-Type": "application/json"})

    try:
        with urlopen(request, timeout=60) as response:
            payload = json.load(response)
        raw = payload.get("response") if isinstance(payload, dict) else None
        if isinstance(raw, str):
            sections = _safe_result_guidance(raw, why_terms, review_terms, facts)
            if sections:
                return ResultGuidanceResponse(explanation=sections, source="ollama")
        logger.warning("Ollama no devolvió ayuda personalizada válida")
    except (URLError, TimeoutError, OSError, ValueError):
        logger.info("Ayuda personalizada: se utiliza el respaldo determinista")
    return ResultGuidanceResponse(explanation=fallback, source="deterministic")
