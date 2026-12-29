# Coordina el motor financiero y la explicación para construir el resultado completo.

from app.domain.allocation import propose_allocation
from app.domain.health import assess_financial_health
from app.domain.projection import project_plan
from app.domain.risk import assess_risk
from app.schemas import FinancialProfileInput, PlanResult
from app.services.explanation import explain_with_ollama


DISCLAIMER = "Prototipo académico. No constituye asesoramiento financiero ni ejecuta operaciones reales."


def create_plan(data: FinancialProfileInput) -> PlanResult:
    # Primero se calculan todos los resultados; el LLM solo interviene en la explicación.
    health = assess_financial_health(data)
    risk = assess_risk(data, health)
    allocation = propose_allocation(risk, health)
    projection = project_plan(data, risk, allocation)
    sections, source, model = explain_with_ollama(data, health, risk, allocation, projection)
    return PlanResult(
        health=health,
        risk=risk,
        allocation=allocation,
        projection=projection,
        explanation="\n\n".join(sections.model_dump().values()),
        explanation_sections=sections,
        explanation_source=source,
        explanation_model=model,
        disclaimer=DISCLAIMER,
    )
