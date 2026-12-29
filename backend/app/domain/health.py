# Calcula la salud financiera, los indicadores de liquidez y las alertas del escenario.

from app.schemas import FinancialHealth, FinancialProfileInput, MetricResult


def _metric(value: float, score: int, good_threshold: int = 70) -> MetricResult:
    status = "good" if score >= good_threshold else "warning" if score >= 40 else "critical"
    return MetricResult(value=round(value, 2), score=max(0, min(100, score)), status=status)


def assess_financial_health(data: FinancialProfileInput) -> FinancialHealth:
    # Calcula el excedente antes de aportar y el colchón que queda tras la inversión inicial.
    cash_flow = data.monthly_income - data.monthly_expenses - data.monthly_debt_payments
    contribution_headroom = cash_flow - data.monthly_contribution
    savings_rate = cash_flow / data.monthly_income
    debt_ratio = data.monthly_debt_payments / data.monthly_income
    essential_outflow = max(data.monthly_expenses + data.monthly_debt_payments, 1)
    available_after_investment = max(0, data.liquid_savings - data.initial_investment)
    emergency_months = available_after_investment / essential_outflow
    emergency_fund_target = essential_outflow * 6
    max_initial_investment = max(0, data.liquid_savings - essential_outflow * 3)

    # La puntuación global combina ahorro (35 %), deuda (30 %) y fondo de emergencia (35 %).
    savings_score = round(max(0, min(100, savings_rate / 0.20 * 100)))
    debt_score = round(max(0, min(100, (0.40 - debt_ratio) / 0.40 * 100)))
    emergency_score = round(max(0, min(100, emergency_months / 6 * 100)))
    global_score = round(0.35 * savings_score + 0.30 * debt_score + 0.35 * emergency_score)

    # Las alertas identifican restricciones de presupuesto, endeudamiento y liquidez.
    alerts: list[str] = []
    if cash_flow < 0:
        alerts.append("Los gastos y pagos de deuda superan los ingresos mensuales.")
    if emergency_months < 3:
        alerts.append("El fondo de emergencia no cubre tres meses de gastos.")
    if debt_ratio > 0.35:
        alerts.append("La carga mensual de deuda es elevada respecto a los ingresos.")
    if contribution_headroom < 0:
        alerts.append("La aportación mensual indicada supera el excedente disponible.")
    if data.initial_investment > max_initial_investment:
        alerts.append("La inversión inicial reduciría el colchón por debajo de tres meses de gastos.")

    positives: list[str] = []
    if savings_rate >= 0.20:
        positives.append("La capacidad de ahorro mensual supera el 20 % de los ingresos.")
    if emergency_months >= 6:
        positives.append("El fondo de emergencia restante cubre al menos seis meses.")
    if debt_ratio <= 0.15:
        positives.append("La carga mensual de deuda es reducida.")

    # Se condiciona la inversión si no hay excedente positivo, la aportación no encaja o falta fondo mínimo.
    return FinancialHealth(
        monthly_cash_flow=round(cash_flow, 2),
        contribution_headroom=round(contribution_headroom, 2),
        available_after_investment=round(available_after_investment, 2),
        emergency_fund_target=round(emergency_fund_target, 2),
        max_initial_investment=round(max_initial_investment, 2),
        savings_rate=_metric(savings_rate, savings_score),
        debt_service_ratio=_metric(debt_ratio, debt_score),
        emergency_months=_metric(emergency_months, emergency_score),
        global_score=global_score,
        investment_blocked=cash_flow <= 0 or contribution_headroom < 0 or emergency_months < 3,
        alerts=alerts,
        positives=positives,
    )
