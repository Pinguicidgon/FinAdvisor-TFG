# Pruebas de los cálculos financieros, perfiles, asignaciones y proyecciones.

import sys
import unittest
from pathlib import Path


sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.domain.allocation import propose_allocation
from app.domain.health import assess_financial_health
from app.domain.projection import project_plan
from app.domain.risk import assess_risk
from app.schemas import FinancialProfileInput
from pydantic import ValidationError


def profile(**overrides):
    values = {
        "age": 27,
        "monthly_income": 2500,
        "monthly_expenses": 1300,
        "liquid_savings": 12000,
        "total_debt": 0,
        "monthly_debt_payments": 0,
        "initial_investment": 5000,
        "monthly_contribution": 400,
        "horizon_years": 15,
        "objective": "Crear patrimonio a largo plazo",
        "knowledge_level": "intermediate",
        "loss_reaction": "hold",
        "income_stability": "high",
    }
    values.update(overrides)
    return FinancialProfileInput(**values)


class DomainTests(unittest.TestCase):
    def test_healthy_profile_is_not_blocked(self):
        result = assess_financial_health(profile())
        self.assertFalse(result.investment_blocked)
        self.assertGreaterEqual(result.global_score, 70)

    def test_low_emergency_fund_blocks_investment(self):
        data = profile(liquid_savings=500, initial_investment=0)
        health = assess_financial_health(data)
        risk = assess_risk(data, health)
        self.assertTrue(health.investment_blocked)
        self.assertLessEqual(risk.final_score, 35)

    def test_allocation_weights_sum_to_one(self):
        data = profile()
        health = assess_financial_health(data)
        risk = assess_risk(data, health)
        allocation = propose_allocation(risk, health)
        self.assertAlmostEqual(sum(item.weight for item in allocation), 1.0)

    def test_tolerance_never_overrides_lower_capacity(self):
        data = profile(liquid_savings=500, initial_investment=0, loss_reaction="buy_more", knowledge_level="advanced")
        health = assess_financial_health(data)
        risk = assess_risk(data, health)
        self.assertLessEqual(risk.final_score, risk.capacity_score)

    def test_initial_investment_is_removed_from_emergency_fund(self):
        data = profile(liquid_savings=12000, initial_investment=7000, monthly_expenses=1300)
        health = assess_financial_health(data)
        self.assertAlmostEqual(health.available_after_investment, 5000)
        self.assertAlmostEqual(health.emergency_months.value, 3.85, places=2)

    def test_unaffordable_monthly_contribution_blocks_investment(self):
        data = profile(monthly_income=2000, monthly_expenses=1700, monthly_contribution=400)
        health = assess_financial_health(data)
        self.assertTrue(health.investment_blocked)
        self.assertTrue(any("aportación mensual" in alert for alert in health.alerts))

    def test_initial_investment_cannot_exceed_liquid_savings(self):
        with self.assertRaises(ValidationError):
            profile(liquid_savings=1000, initial_investment=1001)

    def test_projection_has_ordered_scenarios_and_real_values(self):
        data = profile(target_amount=100000)
        health = assess_financial_health(data)
        risk = assess_risk(data, health)
        allocation = propose_allocation(risk, health)
        result = project_plan(data, risk, allocation)
        values = [item.final_real_value for item in result.scenarios]
        self.assertEqual(values, sorted(values))
        self.assertGreater(result.total_contributed, data.initial_investment)
        self.assertIsNotNone(result.target_gap)

    def test_recommended_drawdown_respects_declared_limit(self):
        for maximum_loss in (5, 10, 20, 30, 40):
            data = profile(max_temporary_loss_pct=maximum_loss)
            health = assess_financial_health(data)
            risk = assess_risk(data, health)
            allocation = propose_allocation(risk, health)
            result = project_plan(data, risk, allocation)
            self.assertLessEqual(result.estimated_drawdown_pct, maximum_loss)

    def test_twenty_percent_limit_caps_profile_at_moderate(self):
        data = profile(max_temporary_loss_pct=20)
        health = assess_financial_health(data)
        risk = assess_risk(data, health)
        self.assertEqual(risk.profile, "moderate")
        self.assertLessEqual(risk.final_score, 59)

    def test_all_profiles_produce_complete_allocations(self):
        cases = [
            {"loss_reaction": "sell_all", "knowledge_level": "none", "max_temporary_loss_pct": 5},
            {"loss_reaction": "sell_part", "knowledge_level": "basic", "max_temporary_loss_pct": 10},
            {"loss_reaction": "hold", "knowledge_level": "intermediate", "max_temporary_loss_pct": 20},
            {"loss_reaction": "buy_more", "knowledge_level": "advanced", "max_temporary_loss_pct": 40},
        ]
        for values in cases:
            data = profile(**values)
            health = assess_financial_health(data)
            risk = assess_risk(data, health)
            allocation = propose_allocation(risk, health)
            self.assertAlmostEqual(sum(item.weight for item in allocation), 1.0)


if __name__ == "__main__":
    unittest.main()
