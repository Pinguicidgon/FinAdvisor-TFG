# Ofrece ayuda educativa contextual con textos de referencia y apoyo de Ollama.

import json
import os
import re
from typing import Literal
from urllib.error import URLError
from urllib.request import Request, urlopen

from pydantic import BaseModel

Topic = Literal["home", "accounts", "movements", "investments", "advisor", "history", "profile", "loss", "result"]
Mode = Literal["brief", "example", "detail"]


class GuidanceRequest(BaseModel):
    topic: Topic
    mode: Mode = "brief"


class GuidanceResponse(BaseModel):
    text: str
    source: Literal["ollama", "deterministic"]


# Contenido educativo de referencia: explicación breve, ejemplo y detalle.
LESSONS: dict[Topic, tuple[str, str, str]] = {
    "home": ("El excedente mensual es lo que queda al restar a los ingresos los gastos y las cuotas de deuda.", "Si los ingresos superan los gastos y las cuotas, queda dinero disponible antes de decidir cuánto aportar a una inversión.", "El excedente se calcula antes de la aportación prevista. El dinero restante después de aportar es una cifra distinta."),
    "accounts": ("El ahorro líquido es dinero al que puedes acceder con facilidad. El formulario precarga el saldo de Cuenta Ahorro.", "El saldo de la cuenta corriente puede estar reservado para pagos próximos. Puedes revisar qué parte de tus saldos quieres contar como ahorro líquido.", "El saldo disponible y el fondo de emergencia son conceptos distintos. El fondo es la parte que decides reservar para imprevistos."),
    "movements": ("La estimación suma las salidas del periodo simulado salvo la aportación a cartera, que se registra aparte.", "El alquiler se cuenta entre los gastos; la aportación a cartera se muestra como salida, pero queda fuera de los gastos que se precargan.", "El total de salidas incluye la inversión. Los gastos usados en el informe la excluyen para no contar la aportación dos veces. Revisa si faltan gastos habituales."),
    "investments": ("La distribución muestra cómo se reparte la cartera simulada entre distintas clases de activos.", "Una cartera puede combinar activos de renta fija y variable. Cada peso indica qué parte del total corresponde a esa clase.", "La distribución de esta pantalla es un ejemplo. El informe del asesor calcula su propia distribución a partir del perfil, con finalidad educativa."),
    "advisor": ("El horizonte es el tiempo que esperas mantener la inversión antes de necesitar ese dinero.", "Un objetivo próximo deja menos tiempo para recuperarse de una caída que uno previsto a largo plazo.", "El plazo ayuda a estimar la capacidad de asumir riesgo. El asesor también considera la situación financiera y la pérdida declarada."),
    "history": ("El historial conserva los informes guardados con los datos que se usaron al generarlos.", "Puedes abrir un informe anterior para consultar su resultado; eso no recalcula la simulación con tus datos actuales.", "Si cambias un importe y quieres ver su efecto, genera un informe nuevo. Los resultados guardados reflejan su propio escenario."),
    "profile": ("FinAdvisor es un prototipo con datos bancarios simulados. El modelo de lenguaje se ejecuta en el entorno local.", "Puedes recorrer la demostración sin conectar una cuenta bancaria.", "El código calcula los resultados y el modelo redacta explicaciones. Si el modelo no responde, la aplicación puede mostrar un texto de respaldo."),
    "loss": ("Una caída temporal reduce el valor de partida. Para recuperarlo, la subida se calcula sobre el importe reducido.", "Imagina que el valor baja y luego se recupera. Como empiezas a subir desde una cantidad menor, la subida porcentual necesaria es mayor que la caída.", "El porcentaje de pérdida usa como base el valor original. El porcentaje de recuperación usa como base el valor restante. La recuperación no está garantizada."),
    "result": ("El perfil resulta de comparar la capacidad financiera con la tolerancia declarada, aplicando los límites del simulador.", "Una persona puede tener capacidad para asumir riesgo, pero declarar que tolera poco. En ese caso, la tolerancia puede limitar el perfil.", "El asesor parte de la menor puntuación entre capacidad y tolerancia. También puede limitar el perfil por la caída declarada o por la situación de liquidez. Consulta los motivos de tu informe."),
}


def explain_guidance(query: GuidanceRequest) -> GuidanceResponse:
    fallback = LESSONS[query.topic][{"brief": 0, "example": 1, "detail": 2}[query.mode]]
    model = os.getenv("OLLAMA_MODEL", "llama3.2:3b")
    base_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
    request = Request(f"{base_url}/api/generate", data=json.dumps({
        "model": model,
        "prompt": ("Reformula este texto educativo en español claro en un párrafo breve. "
                   "Conserva su significado. No añadas cifras, recomendaciones, productos ni hechos. "
                   "Devuelve solo el párrafo. Texto: " + fallback),
        "stream": False,
        "options": {"temperature": 0.0, "num_predict": 120},
    }).encode(), headers={"Content-Type": "application/json"})
    try:
        with urlopen(request, timeout=12) as response:
            payload = json.load(response)
        answer = payload.get("response") if isinstance(payload, dict) else None
        if isinstance(answer, str) and 25 <= len(answer.strip()) <= 550 and not re.search(r"[\d€$%]", answer):
            return GuidanceResponse(text=answer.strip(), source="ollama")
    except (URLError, TimeoutError, OSError, ValueError):
        pass
    return GuidanceResponse(text=fallback, source="deterministic")
