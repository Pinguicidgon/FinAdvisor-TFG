"""Ejecuta casos repetibles contra la API y genera evidencias CSV para la memoria."""

import argparse
import csv
import json
import statistics
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen


BASE = {
    "age": 27,
    "monthly_income": 2500,
    "monthly_expenses": 1300,
    "liquid_savings": 12000,
    "total_debt": 0,
    "monthly_debt_payments": 0,
    "initial_investment": 3000,
    "monthly_contribution": 400,
    "horizon_years": 15,
    "objective": "Crear patrimonio a largo plazo",
    "target_amount": 100000,
    "annual_inflation_pct": 2,
    "knowledge_level": "intermediate",
    "loss_reaction": "hold",
    "max_temporary_loss_pct": 20,
    "income_stability": "high",
    "save_result": False,
}

# Cinco casos financieros del experimento original de la memoria.
CASES = {
    "perfil_sano": {},
    "fondo_insuficiente": {"liquid_savings": 1500, "initial_investment": 0},
    "aportacion_excesiva": {"monthly_income": 1800, "monthly_expenses": 1500, "monthly_contribution": 500},
    "alta_tolerancia_baja_capacidad": {
        "monthly_income": 1800,
        "monthly_expenses": 1500,
        "liquid_savings": 2000,
        "initial_investment": 0,
        "loss_reaction": "buy_more",
        "knowledge_level": "advanced",
        "max_temporary_loss_pct": 40,
    },
    "horizonte_corto": {"horizon_years": 3, "target_amount": 25000},
}


def run_case(url: str, name: str, overrides: dict) -> dict:
    payload = BASE | overrides
    request = Request(
        f"{url.rstrip('/')}/api/v1/plans",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    # Mide el tiempo completo de respuesta del endpoint de análisis.
    started = time.perf_counter()
    with urlopen(request, timeout=180) as response:
        result = json.loads(response.read().decode())
    latency = time.perf_counter() - started
    return {
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "case": name,
        "latency_seconds": round(latency, 3),
        "explanation_source": result["explanation_source"],
        "risk_profile": result["risk"]["profile"],
        "risk_score": result["risk"]["final_score"],
        "health_score": result["health"]["global_score"],
        "investment_blocked": result["health"]["investment_blocked"],
        "allocation_sum": round(sum(item["weight"] for item in result["allocation"]), 6),
        "scenario_count": len(result["projection"]["scenarios"]),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://localhost:8000")
    parser.add_argument("--runs", type=int, default=3)
    parser.add_argument("--output", default="evaluation_results.csv")
    args = parser.parse_args()

    rows = []
    for _ in range(max(1, args.runs)):
        for name, overrides in CASES.items():
            row = run_case(args.url, name, overrides)
            rows.append(row)
            print(f"{name}: {row['explanation_source']} · {row['latency_seconds']} s")

    output = Path(args.output)
    with output.open("w", newline="", encoding="utf-8-sig") as handle:
        writer = csv.DictWriter(handle, fieldnames=rows[0].keys(), delimiter=";")
        writer.writeheader()
        writer.writerows(rows)

    # Resume la latencia y la proporción de explicaciones aceptadas del LLM.
    latencies = [row["latency_seconds"] for row in rows]
    accepted = sum(row["explanation_source"] == "ollama" for row in rows)
    print(f"Resultados: {output.resolve()}")
    print(f"Aceptación LLM: {accepted}/{len(rows)}")
    print(f"Latencia mediana: {statistics.median(latencies):.3f} s")


if __name__ == "__main__":
    main()
