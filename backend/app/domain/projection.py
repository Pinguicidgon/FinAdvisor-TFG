# Proyecta el capital futuro en tres escenarios y lo ajusta por inflación.

from app.schemas import AllocationItem, FinancialProfileInput, ProjectionResult, ProjectionScenario, RiskAssessment


# Hipótesis de rentabilidad anual del simulador, no predicciones del mercado.
RETURN_ASSUMPTIONS = {
    "Liquidez": 0.015,
    "Renta fija": 0.03,
    "Renta variable global": 0.065,
    "Activos diversificadores": 0.045,
}

DRAWDOWNS = {"conservative": 5, "moderate": 15, "dynamic": 25, "aggressive": 40}


def _future_value(initial: float, monthly: float, years: int, annual_rate: float) -> float:
    # Capitaliza la inversión inicial y las aportaciones al final de cada mes.
    months = years * 12
    monthly_rate = annual_rate / 12
    initial_value = initial * (1 + annual_rate) ** years
    if monthly_rate == 0:
        contributions = monthly * months
    else:
        contributions = monthly * (((1 + monthly_rate) ** months - 1) / monthly_rate)
    return initial_value + contributions


def project_plan(
    data: FinancialProfileInput,
    risk: RiskAssessment,
    allocation: list[AllocationItem],
) -> ProjectionResult:
    # Obtiene la rentabilidad ponderada de la cartera y define tres hipótesis.
    base_return = sum(RETURN_ASSUMPTIONS[item.asset_class] * item.weight for item in allocation)
    rates = {
        "prudente": max(0.0, base_return - 0.025),
        "central": base_return,
        "favorable": base_return + 0.025,
    }
    inflation = data.annual_inflation_pct / 100
    scenarios: list[ProjectionScenario] = []
    for name, rate in rates.items():
        nominal = _future_value(data.initial_investment, data.monthly_contribution, data.horizon_years, rate)
        # Descuenta la inflación acumulada para expresar el resultado en euros actuales.
        real = nominal / ((1 + inflation) ** data.horizon_years)
        scenarios.append(
            ProjectionScenario(
                name=name,
                annual_return_pct=round(rate * 100, 2),
                final_nominal_value=round(nominal, 2),
                final_real_value=round(real, 2),
            )
        )

    central = next(item for item in scenarios if item.name == "central")
    # Compara el escenario central con el objetivo, si el usuario ha indicado uno.
    target_gap = None if data.target_amount is None else round(central.final_real_value - data.target_amount, 2)
    return ProjectionResult(
        years=data.horizon_years,
        total_contributed=round(data.initial_investment + data.monthly_contribution * data.horizon_years * 12, 2),
        scenarios=scenarios,
        target_amount=data.target_amount,
        target_gap=target_gap,
        estimated_drawdown_pct=DRAWDOWNS[risk.profile],
        methodology=(
            "Proyección educativa por capitalización compuesta con tres hipótesis de rentabilidad, "
            "aportaciones al final de cada mes y ajuste por inflación. No es una predicción."
        ),
    )
