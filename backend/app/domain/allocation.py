# Asigna una distribución orientativa de activos según el perfil de riesgo.

from app.schemas import AllocationItem, FinancialHealth, RiskAssessment


# Pesos porcentuales de las carteras orientativas por perfil.
ALLOCATIONS = {
    "conservative": {"Liquidez": 25, "Renta fija": 60, "Renta variable global": 15},
    "moderate": {"Liquidez": 10, "Renta fija": 45, "Renta variable global": 40, "Activos diversificadores": 5},
    "dynamic": {"Liquidez": 5, "Renta fija": 25, "Renta variable global": 60, "Activos diversificadores": 10},
    "aggressive": {"Liquidez": 5, "Renta fija": 10, "Renta variable global": 75, "Activos diversificadores": 10},
}


def propose_allocation(risk: RiskAssessment, health: FinancialHealth) -> list[AllocationItem]:
    profile = "conservative" if health.investment_blocked else risk.profile
    return [AllocationItem(asset_class=name, weight=weight / 100) for name, weight in ALLOCATIONS[profile].items()]
