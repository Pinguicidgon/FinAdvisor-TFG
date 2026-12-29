# Pruebas del contrato de la API: estado del sistema y validación de entradas.

import sys
import unittest
from pathlib import Path


sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient

from app.main import app


class ApiContractTests(unittest.TestCase):
    def test_health_exposes_version(self):
        with TestClient(app) as client:
            response = client.get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "ok")
        self.assertEqual(response.json()["version"], "1.0.3")

    def test_rejects_investment_above_liquid_savings(self):
        payload = {
            "age": 30,
            "monthly_income": 2500,
            "monthly_expenses": 1200,
            "liquid_savings": 1000,
            "total_debt": 0,
            "monthly_debt_payments": 0,
            "initial_investment": 1500,
            "monthly_contribution": 300,
            "horizon_years": 15,
            "objective": "Crear patrimonio",
            "knowledge_level": "basic",
            "loss_reaction": "hold",
            "income_stability": "high"
        }
        with TestClient(app) as client:
            response = client.post("/api/v1/plans", json=payload)
        self.assertEqual(response.status_code, 422)
        self.assertIn("inversión inicial", str(response.json()).lower())


if __name__ == "__main__":
    unittest.main()
