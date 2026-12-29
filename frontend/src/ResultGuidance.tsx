// Explica los motivos del resultado y los aspectos que pueden revisarse en otro escenario.

import { useEffect, useState } from "react";
import type { FinancialForm, Plan } from "./App";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
const euro = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });
const monthNumber = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });
const names: Record<string, string> = {
  conservative: "conservador", moderate: "moderado", dynamic: "dinámico", aggressive: "agresivo",
};

type Facts = {
  profile: string;
  risk_basis: "capacity" | "tolerance" | "equal";
  risk_limit: "liquidity" | "loss" | "none";
  cash_flow: "nonpositive" | "positive";
  contribution: "excessive" | "affordable";
  reserve: "below_minimum" | "below_reference" | "adequate";
  debt: "high" | "not_high";
  goal: "below" | "reached" | "missing";
};
type Sections = { why: string; next_step: string };
type Guidance = { explanation: Sections; source: "ollama" | "deterministic" };

// Interpreta el resultado original, no el cuestionario editable.
// La API recibe categorías predefinidas; las cifras permanecen en la interfaz.
function describeResult(plan: Plan, snapshot: FinancialForm | null) {
  const { health, risk, projection } = plan;
  const hasAlert = (message: string) => health.alerts.includes(message);
  const base = Math.min(risk.capacity_score, risk.tolerance_score);
  const minimumFund = health.emergency_fund_target / 2;
  const negativeCash = health.investment_blocked && health.monthly_cash_flow <= 0;
  const excessive = health.contribution_headroom < 0 ||
    hasAlert("La aportación mensual indicada supera el excedente disponible.");
  const belowMinimum = hasAlert("El fondo de emergencia no cubre tres meses de gastos.") ||
    health.available_after_investment < minimumFund;
  const belowReference = !belowMinimum &&
    health.available_after_investment < health.emergency_fund_target;
  const highDebt = hasAlert("La carga mensual de deuda es elevada respecto a los ingresos.");
  // Clasifica los hechos del resultado para solicitar una explicación cualitativa.
  const facts: Facts = {
    profile: risk.profile,
    risk_basis: risk.capacity_score < risk.tolerance_score ? "capacity" :
      risk.tolerance_score < risk.capacity_score ? "tolerance" : "equal",
    risk_limit: health.investment_blocked ? "liquidity" : risk.final_score < base ? "loss" : "none",
    cash_flow: negativeCash ? "nonpositive" : "positive",
    contribution: excessive ? "excessive" : "affordable",
    reserve: belowMinimum ? "below_minimum" : belowReference ? "below_reference" : "adequate",
    debt: highDebt ? "high" : "not_high",
    goal: projection.target_gap === null ? "missing" : projection.target_gap < 0 ? "below" : "reached",
  };

  const profile = names[risk.profile];
  const causes: string[] = [];
  const improvements: string[] = [];
  const reasons: string[] = [];
  const details: string[] = [];

  if (negativeCash) {
    causes.push("no queda dinero disponible después de los gastos y las cuotas");
    reasons.push(`Excedente mensual: ${euro.format(health.monthly_cash_flow)}.`);
    improvements.push("Simula qué ocurriría con gastos o cuotas menores, o con ingresos sostenibles mayores.");
  }
  if (excessive) {
    causes.push("la aportación mensual supera tu presupuesto");
    const amount = snapshot ? snapshot.monthly_contribution :
      health.monthly_cash_flow - health.contribution_headroom;
    const available = Math.max(0, health.monthly_cash_flow);
    reasons.push(health.monthly_cash_flow > 0
      ? `Te quedan ${euro.format(health.monthly_cash_flow)} al mes, pero planteas aportar ${euro.format(amount)}. Te faltarían ${euro.format(Math.max(0, -health.contribution_headroom))} al mes para mantener el plan.`
      : `Aportación planteada: ${euro.format(amount)} al mes. Saldo tras aportar: ${euro.format(health.contribution_headroom)}.`);
    if (!negativeCash) {
      improvements.push(`Compara una aportación mensual no superior al excedente de ${euro.format(available)}. El máximo teórico dejaría el saldo mensual restante a cero.`);
    }
  }
  if (belowMinimum) {
    causes.push("el fondo de emergencia restante no alcanza el mínimo");
    reasons.push(`Fondo restante: ${euro.format(health.available_after_investment)}; mínimo del simulador: ${euro.format(minimumFund)}.`);
    if (snapshot && snapshot.liquid_savings >= minimumFund) {
      improvements.push(`Compara una inversión inicial de hasta ${euro.format(health.max_initial_investment)} para conservar ese mínimo, con los demás datos del escenario.`);
    } else {
      improvements.push("Compara una reserva mayor o una inversión inicial menor. Si la reserva no alcanza el mínimo ni sin invertir, primero habría que aumentar el ahorro líquido.");
    }
  } else if (belowReference) {
    improvements.push(`El fondo cumple el mínimo, pero le faltan ${euro.format(health.emergency_fund_target - health.available_after_investment)} para la referencia de seis meses. Esto no es un motivo de bloqueo.`);
  }
  if (highDebt) {
    improvements.push("La carga de deuda es elevada según el simulador; compara el efecto de unas cuotas menores.");
  }

  let why: string;
  if (health.investment_blocked) {
    why = `El plan queda condicionado porque ${causes.length ? causes.join(" y ") : "existe una restricción de liquidez"}. Por eso el simulador limita el riesgo al perfil ${profile}.`;
  } else if (facts.risk_limit === "loss") {
    why = `El perfil ${profile} se debe al límite de pérdida temporal que has declarado. La puntuación inicial puede ser mayor, pero el simulador aplica esa restricción.`;
  } else {
    const basis = facts.risk_basis === "capacity" ? "tu situación financiera permite asumir menos riesgo del que declaras tolerar" :
      facts.risk_basis === "tolerance" ? "tu tolerancia al riesgo es más prudente que tu capacidad financiera" :
      "la capacidad financiera y la tolerancia declarada coinciden";
    why = `El perfil ${profile} se obtiene porque ${basis}. El plan no presenta bloqueos de liquidez.`;
  }

  details.push(`Capacidad financiera: ${risk.capacity_score}/100 · Tolerancia: ${risk.tolerance_score}/100 · Puntuación final: ${risk.final_score}/100.`);
  if (snapshot) {
    details.push(`Horizonte: ${snapshot.horizon_years} años · Pérdida temporal declarada: ${snapshot.max_temporary_loss_pct} %.`);
    if (projection.estimated_drawdown_pct > snapshot.max_temporary_loss_pct) {
      details.push("La caída orientativa supera la pérdida declarada. Se muestran las cifras originales del simulador sin modificarlas.");
    }
  }
  details.push(`Caída orientativa del perfil: ${projection.estimated_drawdown_pct} %. No es un límite garantizado de pérdidas.`);
  details.push(`Fondo de emergencia restante: ${monthNumber.format(health.emergency_months.value)} meses.`);

  const central = projection.scenarios.find((scenario) => scenario.name === "central");
  if (projection.target_gap !== null && projection.target_amount !== null && central) {
    const gap = projection.target_gap;
    if (gap < 0) {
      improvements.push(`El escenario central proyecta ${euro.format(central.final_real_value)} frente a un objetivo de ${euro.format(projection.target_amount)}: faltan ${euro.format(-gap)} en euros actuales.`);
    } else {
      improvements.push(`El escenario central supera o alcanza el objetivo bajo las hipótesis utilizadas. El resultado no está garantizado.`);
    }
  }
  let next_step: string;
  if (negativeCash) {
    next_step = "Primero revisa el presupuesto mensual antes de comparar aportaciones a una inversión.";
  } else if (excessive) {
    next_step = "Compara una aportación que encaje en el dinero disponible cada mes.";
  } else if (belowMinimum) {
    next_step = "Revisa cuánto dinero quedaría reservado para imprevistos antes de plantear la inversión.";
  } else if (belowReference) {
    next_step = "Puedes comparar el efecto de conservar más liquidez, sin intentar subir el perfil de riesgo por sí solo.";
  } else if (highDebt) {
    next_step = "Compara cómo variaría el escenario si cambiaran las cuotas mensuales.";
  } else if (facts.goal === "below") {
    next_step = "Simula otro horizonte, objetivo o aportación compatible con el presupuesto para comparar el resultado.";
  } else if (facts.goal === "reached") {
    next_step = "Revisa también el escenario prudente y las hipótesis utilizadas: la proyección no garantiza alcanzar el objetivo.";
  } else {
    next_step = "Puedes introducir un capital objetivo y comparar escenarios, revisando los datos cuando tu situación cambie.";
  }
  if (health.investment_blocked && central) {
    improvements.push("Las proyecciones utilizan las aportaciones que has indicado, aunque el plan esté condicionado. Son simulaciones, no una indicación de invertir.");
  } else if (facts.goal === "below" && next_step.indexOf("horizonte") === -1) {
    improvements.push("Puedes comparar otro horizonte u objetivo; alcanzar el objetivo no está garantizado.");
  }
  return { facts, fallback: { why, next_step }, reasons, improvements, details };
}

export default function ResultGuidance({ plan, snapshot }: { plan: Plan; snapshot: FinancialForm | null }) {
  const notes = describeResult(plan, snapshot);
  const request = JSON.stringify(notes.facts);
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<{ request: string; attempt: number; value: Guidance | null } | null>(null);
  const current = answer?.request === request && answer.attempt === attempt ? answer : null;
  const isPending = current === null;
  const generated = current?.value?.source === "ollama" ? current.value.explanation : null;
  // Muestra los datos de inmediato; Ollama puede mejorar la redacción
  // sin modificar el análisis financiero ya calculado y guardado.
  const text = generated ?? notes.fallback;

  useEffect(() => {
    const controller = new AbortController();
    let disposed = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    // Retrasa la petición un ciclo para evitar llamadas duplicadas en el modo de desarrollo de React.
    const start = setTimeout(async () => {
      timeout = setTimeout(() => controller.abort(), 65000);
      try {
        const response = await fetch(`${API_URL}/api/v1/guidance/result`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: request,
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Guidance unavailable");
        const value: Guidance = await response.json();
        if (!disposed) setAnswer({ request, attempt, value });
      } catch {
        if (!disposed) setAnswer({ request, attempt, value: null });
      } finally {
        if (timeout) clearTimeout(timeout);
      }
    }, 0);
    return () => {
      disposed = true;
      clearTimeout(start);
      if (timeout) clearTimeout(timeout);
      controller.abort();
    };
  }, [request, attempt]);

  return <section className="decision-panel">
    <div className="decision-heading">
      <h3>¿Por qué me ha salido este resultado?</h3>
      <span className={`source ${generated ? "ollama" : "deterministic"}`}>
        {generated ? "LLM local" : "Respaldo determinista"}
      </span>
    </div>
    <p className="decision-text">{text.why}</p>
    {notes.reasons.length > 0 && <ul className="decision-evidence">{notes.reasons.map((item) => <li key={item}>{item}</li>)}</ul>}
    <h3>¿Qué podría mejorar o cambiar?</h3>
    <p className="decision-text">{text.next_step}</p>
    {notes.improvements.length > 0 && <ul className="decision-evidence">{notes.improvements.map((item) => <li key={item}>{item}</li>)}</ul>}
    <details className="decision-details">
      <summary>Ver cómo se obtuvo la puntuación</summary>
      <ul>{notes.details.map((item) => <li key={item}>{item}</li>)}</ul>
    </details>
    <div aria-live="polite" className="decision-status">
      {isPending ? <span>El modelo local está preparando una explicación más natural. Los resultados ya están disponibles.</span> :
        !generated ? <><span>Se mantiene la explicación de respaldo.</span><button type="button" className="text-button" onClick={() => setAttempt((value) => value + 1)}>Volver a intentar</button></> : null}
    </div>
    <p className="caption">Las cifras proceden del motor financiero. Se trata de comparaciones educativas, no de recomendaciones de compra o venta.</p>
  </section>;
}
