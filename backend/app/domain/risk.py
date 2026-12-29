# Estima la capacidad y la tolerancia al riesgo y determina el perfil resultante.

from app.schemas import FinancialHealth, FinancialProfileInput, RiskAssessment


# Puntuaciones asociadas a las respuestas cualitativas del cuestionario.
KNOWLEDGE = {"none": 15, "basic": 35, "intermediate": 65, "advanced": 90}
REACTION = {"sell_all": 10, "sell_part": 30, "hold": 65, "buy_more": 90}
STABILITY = {"low": 20, "medium": 60, "high": 90}


def assess_risk(data: FinancialProfileInput, health: FinancialHealth) -> RiskAssessment:
    horizon_score = min(100, data.horizon_years * 7)
    age_score = max(10, min(100, 120 - data.age))
    # Capacidad objetiva: salud financiera, horizonte, estabilidad de ingresos y edad.
    capacity = round(
        0.35 * health.global_score
        + 0.30 * horizon_score
        + 0.20 * STABILITY[data.income_stability]
        + 0.15 * age_score
    )
    # Tolerancia declarada: reacción ante caídas, conocimientos, plazo y pérdida soportable.
    loss_score = min(100, data.max_temporary_loss_pct * 2.5)
    tolerance = round(
        0.35 * REACTION[data.loss_reaction]
        + 0.25 * KNOWLEDGE[data.knowledge_level]
        + 0.20 * horizon_score
        + 0.20 * loss_score
    )
    # Se adopta el menor de los dos resultados antes de aplicar las restricciones.
    final = min(capacity, tolerance)

    # La puntuación nunca puede recomendar un perfil cuya caída orientativa
    # supere la pérdida máxima declarada por la persona.
    if data.max_temporary_loss_pct <= 10:
        final = min(final, 34)
    elif data.max_temporary_loss_pct <= 20:
        final = min(final, 59)
    elif data.max_temporary_loss_pct <= 30:
        final = min(final, 79)
    # Las restricciones de liquidez limitan el riesgo al rango conservador.
    if health.investment_blocked:
        final = min(final, 34)

    if final < 35:
        profile = "conservative"
    elif final < 60:
        profile = "moderate"
    elif final < 80:
        profile = "dynamic"
    else:
        profile = "aggressive"

    reasons = [
        f"Horizonte de {data.horizon_years} años.",
        f"Capacidad financiera estimada en {capacity}/100.",
        f"Tolerancia declarada estimada en {tolerance}/100.",
        f"Caída temporal máxima declarada del {data.max_temporary_loss_pct}%.",
    ]
    if health.investment_blocked:
        reasons.append("El perfil se limita temporalmente por la situación de liquidez.")
    if final < min(capacity, tolerance):
        reasons.append("El perfil se limita para respetar la caída temporal máxima declarada.")

    return RiskAssessment(
        capacity_score=capacity,
        tolerance_score=tolerance,
        final_score=final,
        profile=profile,
        reasons=reasons,
    )
