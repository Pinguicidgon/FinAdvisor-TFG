# Pruebas de los controles que validan las explicaciones generadas por el modelo.

import sys
import unittest
from pathlib import Path


sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services.explanation import _qualitative_text, _safe_llm_sections


class ExplanationValidationTests(unittest.TestCase):
    def test_accepts_complete_qualitative_json(self):
        raw = """{
          "summary": "El perfil combina un horizonte amplio con una actitud estable ante la volatilidad.",
          "health": "La situación permite plantear aportaciones manteniendo un colchón de seguridad adecuado.",
          "risk": "La capacidad y la tolerancia se han considerado conjuntamente para limitar la exposición.",
          "allocation": "La distribución reparte el riesgo entre varias clases de activos de forma coherente.",
          "next_step": "Conviene revisar el escenario cuando cambien los ingresos, los gastos o el objetivo."
        }"""
        self.assertIsNotNone(_safe_llm_sections(raw))

    def test_rejects_hallucinated_numbers_or_currency(self):
        raw = """{
          "summary": "El perfil tiene una puntuación de 82 puntos.",
          "health": "La situación financiera es adecuada para mantener el plan planteado.",
          "risk": "La capacidad y la tolerancia se han considerado de forma conjunta.",
          "allocation": "La distribución reparte el riesgo entre distintas clases de activos.",
          "next_step": "Conviene revisar el escenario cuando cambien las circunstancias."
        }"""
        self.assertIsNone(_safe_llm_sections(raw))

    def test_rejects_missing_sections(self):
        self.assertIsNone(_safe_llm_sections('{"summary": "Texto incompleto para el análisis."}'))

    def test_quantitative_tokens_are_removed_before_llm(self):
        cleaned = _qualitative_text("Ahorrar 100.000 € para una vivienda al 20 %")
        self.assertNotRegex(cleaned, r"[\d€$%]")


if __name__ == "__main__":
    unittest.main()
