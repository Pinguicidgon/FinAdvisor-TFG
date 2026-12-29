# Define y valida los datos de entrada y salida de la API con Pydantic.

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator


class FinancialProfileInput(BaseModel):
    age: int = Field(ge=18, le=100)
    monthly_income: float = Field(gt=0)
    monthly_expenses: float = Field(ge=0)
    liquid_savings: float = Field(ge=0)
    total_debt: float = Field(ge=0)
    monthly_debt_payments: float = Field(ge=0)
    initial_investment: float = Field(ge=0)
    monthly_contribution: float = Field(ge=0)
    horizon_years: int = Field(ge=1, le=50)
    objective: str = Field(min_length=3, max_length=200)
    target_amount: float | None = Field(default=None, gt=0)
    annual_inflation_pct: float = Field(default=2.0, ge=0, le=10)
    knowledge_level: Literal["none", "basic", "intermediate", "advanced"]
    loss_reaction: Literal["sell_all", "sell_part", "hold", "buy_more"]
    max_temporary_loss_pct: int = Field(default=20, ge=5, le=50)
    income_stability: Literal["low", "medium", "high"]
    save_result: bool = True

    @model_validator(mode="after")
    def validate_cash_flow(self):
        if self.monthly_debt_payments > self.monthly_income:
            raise ValueError("Los pagos mensuales de deuda no pueden superar los ingresos")
        if self.initial_investment > self.liquid_savings:
            raise ValueError("La inversión inicial no puede superar el ahorro líquido")
        return self


class MetricResult(BaseModel):
    value: float
    score: int = Field(ge=0, le=100)
    status: Literal["good", "warning", "critical"]


class FinancialHealth(BaseModel):
    monthly_cash_flow: float
    contribution_headroom: float
    available_after_investment: float
    emergency_fund_target: float
    max_initial_investment: float
    savings_rate: MetricResult
    debt_service_ratio: MetricResult
    emergency_months: MetricResult
    global_score: int = Field(ge=0, le=100)
    investment_blocked: bool
    alerts: list[str]
    positives: list[str]


class RiskAssessment(BaseModel):
    capacity_score: int = Field(ge=0, le=100)
    tolerance_score: int = Field(ge=0, le=100)
    final_score: int = Field(ge=0, le=100)
    profile: Literal["conservative", "moderate", "dynamic", "aggressive"]
    reasons: list[str]


class AllocationItem(BaseModel):
    asset_class: str
    weight: float = Field(ge=0, le=1)


class ProjectionScenario(BaseModel):
    name: Literal["prudente", "central", "favorable"]
    annual_return_pct: float
    final_nominal_value: float
    final_real_value: float


class ProjectionResult(BaseModel):
    years: int
    total_contributed: float
    scenarios: list[ProjectionScenario]
    target_amount: float | None
    target_gap: float | None
    estimated_drawdown_pct: int
    methodology: str


class ExplanationSections(BaseModel):
    summary: str
    health: str
    risk: str
    allocation: str
    next_step: str


class PlanResult(BaseModel):
    plan_id: int | None = None
    created_at: datetime | None = None
    health: FinancialHealth
    risk: RiskAssessment
    allocation: list[AllocationItem]
    projection: ProjectionResult
    explanation: str
    explanation_sections: ExplanationSections
    explanation_source: Literal["ollama", "deterministic"]
    explanation_model: str | None = None
    disclaimer: str


class StoredPlan(BaseModel):
    id: int
    objective: str
    created_at: datetime
    result: PlanResult
    input_data: FinancialProfileInput | None = None


class SystemStatus(BaseModel):
    api: Literal["ok"]
    database: Literal["ok", "error"]
    ollama: Literal["ready", "unavailable", "model_missing"]
    model: str
