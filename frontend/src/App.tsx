// Gestiona el formulario del asesor, los resultados y la recuperación de escenarios del historial.

import ContextHelp from "./ContextHelp";
import ResultGuidance from "./ResultGuidance";
import { advisorDefaults } from "./bankData";
import { FormEvent, useEffect, useMemo, useState } from "react";

type Metric = { value: number; score: number; status: "good" | "warning" | "critical" };
export type Plan = {
  plan_id: number | null;
  created_at: string | null;
  health: {
    monthly_cash_flow: number;
    contribution_headroom: number;
    available_after_investment: number;
    emergency_fund_target: number;
    max_initial_investment: number;
    savings_rate: Metric;
    debt_service_ratio: Metric;
    emergency_months: Metric;
    global_score: number;
    investment_blocked: boolean;
    alerts: string[];
    positives: string[];
  };
  risk: { profile: string; capacity_score: number; tolerance_score: number; final_score: number; reasons: string[] };
  allocation: { asset_class: string; weight: number }[];
  projection: {
    years: number;
    total_contributed: number;
    scenarios: { name: string; annual_return_pct: number; final_nominal_value: number; final_real_value: number }[];
    target_amount: number | null;
    target_gap: number | null;
    estimated_drawdown_pct: number;
    methodology: string;
  };
  explanation: string;
  explanation_sections: Record<"summary" | "health" | "risk" | "allocation" | "next_step", string>;
  explanation_source: "ollama" | "deterministic";
  explanation_model: string | null;
  disclaimer: string;
};

type StoredPlan = { id: number; objective: string; created_at: string; result: Plan; input_data: FinancialForm | null };

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
const euro = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });
const percent = new Intl.NumberFormat("es-ES", { style: "percent", maximumFractionDigits: 1 });
const precisePercent = new Intl.NumberFormat("es-ES", { style: "percent", maximumFractionDigits: 2 });
const monthNumber = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });
const profileNames: Record<string, string> = {
  conservative: "conservador",
  moderate: "moderado",
  dynamic: "dinámico",
  aggressive: "agresivo",
};

// Valores iniciales del cuestionario, con ingresos y gastos del portal simulado.
const initial = {
  age: 27,
  ...advisorDefaults,
  total_debt: 0,
  monthly_debt_payments: 0,
  initial_investment: 3000,
  monthly_contribution: 400,
  horizon_years: 15,
  objective: "Crear patrimonio a largo plazo",
  target_amount: 100000 as number | null,
  annual_inflation_pct: 2,
  knowledge_level: "intermediate",
  loss_reaction: "hold",
  max_temporary_loss_pct: 20,
  income_stability: "high",
  save_result: true,
};

export type FinancialForm = typeof initial;

export default function App({ onOpenPlan }: { onOpenPlan?: () => void }) {
  const [form, setForm] = useState<FinancialForm>(initial);
  const [snapshot, setSnapshot] = useState<FinancialForm | null>(null);
  const [fromHistory, setFromHistory] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [history, setHistory] = useState<StoredPlan[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");

  // Detecta cambios respecto a los datos del último resultado mostrado.
  const hasChanges = snapshot !== null && (Object.keys(initial) as (keyof FinancialForm)[])
    .some((key) => key !== "save_result" && form[key] !== snapshot[key]);

  function reset() {
    setForm({ ...initial });
    setPlan(null);
    setSnapshot(null);
    setFromHistory(false);
    setError("");
  }

  const monthlySurplus = useMemo(
    () => form.monthly_income - form.monthly_expenses - form.monthly_debt_payments,
    [form.monthly_income, form.monthly_expenses, form.monthly_debt_payments],
  );

  useEffect(() => {
    void loadHistory();
  }, []);

  async function loadHistory() {
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const response = await fetch(`${API_URL}/api/v1/plans?limit=6`);
      if (!response.ok) throw new Error();
      setHistory(await response.json());
    } catch {
      setHistoryError("No se pudo consultar el historial. Comprueba que la base de datos esté disponible.");
    } finally {
      setHistoryLoading(false);
    }
  }

  const update = (key: keyof typeof form, value: string | boolean) => {
    const next = key === "target_amount" && value === "" ? null
      : typeof initial[key] === "number" ? Number(value) : value;
    setForm((current) => ({ ...current, [key]: next }));
  };

  // Envía una copia del cuestionario; los resultados quedan vinculados a esos datos.
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (loading) return;
    const submitted = { ...form };
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/v1/plans`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(submitted),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        const detail = body?.detail;
        const message = Array.isArray(detail) ? detail.map((item) => item.msg).join(" · ") : detail;
        throw new Error(message || "No se ha podido generar el análisis");
      }
      const result: Plan = await response.json();
      setPlan(result);
      setSnapshot(submitted);
      setFromHistory(false);
      if (submitted.save_result) void loadHistory();
      requestAnimationFrame(() => document.getElementById("result")?.scrollIntoView({ behavior: "smooth" }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Error inesperado");
    } finally {
      setLoading(false);
    }
  }

  // Restaura conjuntamente el resultado y sus datos originales, sin recalcularlos.
  function openHistory(item: StoredPlan) {
    if (loading) return;
    setPlan(item.result);
    setSnapshot(item.input_data ?? null);
    if (item.input_data) setForm({ ...item.input_data, save_result: true });
    setFromHistory(true);
    setError("");
    onOpenPlan?.();
    requestAnimationFrame(() => document.getElementById("result")?.scrollIntoView({ behavior: "smooth" }));
  }

  async function removeHistory(id: number) {
    setHistoryError("");
    try {
      const response = await fetch(`${API_URL}/api/v1/plans/${id}`, { method: "DELETE" });
      if (!response.ok) throw new Error();
      setHistory((items) => items.filter((item) => item.id !== id));
      if (plan?.plan_id === id) {
        setPlan(null);
        setSnapshot(null);
        setFromHistory(false);
      }
    } catch {
      setHistoryError("No se pudo eliminar el escenario. Inténtalo de nuevo.");
    }
  }

  return (
    <div className="advisor-content">
      <section className="principle" aria-label="Principio de funcionamiento">
        <strong>Separación de responsabilidades</strong>
        <span>El motor calcula y conserva las cifras. El LLM transforma resultados validados en lenguaje comprensible.</span>
      </section>

      <section className="layout">
        {plan && !snapshot ? <div className="snapshot-unavailable">
          <h2>Datos originales no disponibles</h2>
          <p>Este registro antiguo no contiene un cuestionario válido. Mostramos solo el resultado guardado para no confundirlo con los datos actuales.</p>
          <button type="button" className="bank-primary" onClick={reset}>Nuevo análisis</button>
        </div> : <form onSubmit={submit} noValidate>
          <div className="form-heading">
            <div><span className="step">Cuestionario</span><h2>Tu perfil financiero</h2></div>
            <button className="text-button" type="button" disabled={loading} onClick={reset}>Restablecer</button>
          </div>

          {fromHistory && <p className="snapshot-note">{hasChanges ? "Estás editando una copia del cuestionario guardado. Genera un nuevo escenario para ver su efecto." : "Datos originales del análisis guardado. Puedes modificarlos y generar un escenario nuevo sin cambiar el anterior."}</p>}
          <details className="context-help" key={fromHistory ? plan?.plan_id : "current"} open={fromHistory || undefined}>
            <summary>{fromHistory ? (hasChanges ? "Ingresos, gastos y ahorro modificados" : "Ingresos, gastos y ahorro originales") : "Revisar o ajustar ingresos, gastos y ahorro"}</summary>
            <p>Ingresos: {euro.format(form.monthly_income)} · Gastos: {euro.format(form.monthly_expenses)} · Ahorro líquido: {euro.format(form.liquid_savings)}</p>
            <div className="grid">
              <Field label="Ingresos mensuales netos" helper="Ingresos netos mensuales del cuestionario." value={form.monthly_income} step={0.01} suffix="€" onChange={(v) => update("monthly_income", v)} />
              <Field label="Gastos mensuales" helper="Gastos del cuestionario, sin la aportación mensual." value={form.monthly_expenses} step={0.01} suffix="€" onChange={(v) => update("monthly_expenses", v)} />
              <Field label="Ahorro líquido disponible" helper="Ahorro líquido disponible antes de la inversión." value={form.liquid_savings} step={0.01} suffix="€" onChange={(v) => update("liquid_savings", v)} />
            </div>
          </details>

          <fieldset>
            <legend>Situación personal y mensual</legend>
            <p className="section-help">Introduce importes netos y una media mensual realista.</p>
            <div className="grid">
              <Field label="Edad" helper="Se utiliza para estimar la capacidad temporal." value={form.age} min={18} max={100} suffix="años" onChange={(v) => update("age", v)} />
              <Select label="Estabilidad de ingresos" helper="Previsibilidad de tus ingresos durante los próximos años." value={form.income_stability} options={[["low","Baja"],["medium","Media"],["high","Alta"]]} onChange={(v) => update("income_stability", v)} />
              <Field label="Cuota mensual de deuda" helper="Suma de préstamos, tarjetas y otras cuotas." value={form.monthly_debt_payments} suffix="€" onChange={(v) => update("monthly_debt_payments", v)} />
              <Field label="Deuda total pendiente" value={form.total_debt} suffix="€" onChange={(v) => update("total_debt", v)} />
            </div>
            <div className={`live-balance ${monthlySurplus < 0 ? "negative" : ""}`}>
              <span>Excedente mensual previo a la inversión</span><strong>{euro.format(monthlySurplus)}</strong>
            </div>
          </fieldset>

          <fieldset>
            <legend>Ahorro y plan de aportaciones</legend>
            <p className="section-help">El sistema comprobará que la inversión no consume tu fondo de emergencia.</p>
            <div className="grid">
              <Field label="Inversión inicial" helper="Cantidad que deseas destinar ahora." value={form.initial_investment} suffix="€" onChange={(v) => update("initial_investment", v)} />
              <Field label="Aportación mensual" value={form.monthly_contribution} suffix="€" onChange={(v) => update("monthly_contribution", v)} />
              <Field label="Horizonte temporal" value={form.horizon_years} min={1} max={50} suffix="años" onChange={(v) => update("horizon_years", v)} />
            </div>
          </fieldset>

          <fieldset>
            <legend>Objetivo y tolerancia al riesgo</legend>
            <label className="objective-field">Objetivo financiero<span className="helper">Describe para qué estás construyendo este plan.</span><input required maxLength={200} value={form.objective} onChange={(e) => update("objective", e.target.value)} /></label>
            <div className="grid">
              <Field label="Capital objetivo (opcional)" helper="Importe deseado en euros actuales. Déjalo vacío si no tienes un objetivo cuantitativo." value={form.target_amount} min={0.01} step={0.01} suffix="€" onChange={(v) => update("target_amount", v)} />
              <Field label="Inflación estimada" helper="Se usa para expresar la proyección en poder adquisitivo actual." value={form.annual_inflation_pct} min={0} max={10} step={0.1} suffix="%" onChange={(v) => update("annual_inflation_pct", v)} />
              <Select label="Conocimientos" helper="Experiencia comprendiendo productos, riesgo y diversificación." value={form.knowledge_level} options={[["none","Ninguno"],["basic","Básicos"],["intermediate","Intermedios"],["advanced","Avanzados"]]} onChange={(v) => update("knowledge_level", v)} />
              <Select label="Ante una caída" helper="Qué harías si tu inversión perdiera valor temporalmente." value={form.loss_reaction} options={[["sell_all","Vendería todo"],["sell_part","Vendería una parte"],["hold","Mantendría"],["buy_more","Aumentaría"]]} onChange={(v) => update("loss_reaction", v)} />
              <Select label="Caída temporal soportable" helper="Pérdida máxima que crees poder tolerar sin abandonar el plan." value={String(form.max_temporary_loss_pct)} options={[...new Set([5, 10, 20, 30, 40, form.max_temporary_loss_pct])].sort((a,b) => a-b).map((value) => [String(value), `Hasta un ${value} %`])} onChange={(v) => update("max_temporary_loss_pct", v)} />
              <ContextHelp topic="loss" question="¿Qué implica una caída temporal?">
                <RecoveryExample loss={20} />
                {form.max_temporary_loss_pct !== 20 && <RecoveryExample loss={form.max_temporary_loss_pct} />}
              </ContextHelp>
            </div>
          </fieldset>

          <label className="check"><input type="checkbox" checked={form.save_result} onChange={(e) => update("save_result", e.target.checked)} /><span><strong>Guardar este escenario</strong><small>Se almacena únicamente en la base de datos local del prototipo.</small></span></label>
          <button className="primary" disabled={loading}>{loading ? <><span className="spinner" /> Analizando con el modelo local…</> : "Generar análisis"}</button>
          {loading && <p className="loading-note">La explicación local puede tardar alrededor de un minuto en CPU.</p>}
          {error && <p className="error" role="alert">{error}</p>}
        </form>}

        <aside id="result" className={!plan ? "result-empty" : ""}>
          {!plan ? <EmptyResult /> : <>
            <div className="snapshot-note" role="status">
              {fromHistory ? "Análisis guardado" : "Último análisis generado"}
              {plan.created_at ? ` · ${new Date(plan.created_at).toLocaleString("es-ES")}` : ""}
              {snapshot && <strong>{snapshot.objective}</strong>}
            </div>
            {hasChanges && <p className="snapshot-warning" role="status">Has modificado el cuestionario. El resultado corresponde a los datos anteriores; genera un nuevo análisis para actualizarlo.</p>}
            <Results key={plan.plan_id ?? plan.explanation} plan={plan} snapshot={snapshot} />
          </>}
        </aside>
      </section>

      <section className="history">
          <div className="section-title"><div><span className="step">Persistencia local</span><h2>Escenarios guardados</h2><p className="history-copy">Recupera un análisis anterior para revisar su perfil, proyección y explicación.</p></div><span>{history.length} recientes</span></div>
          {historyError && <p className="error" role="alert">{historyError} <button type="button" className="text-button" onClick={() => void loadHistory()}>Reintentar</button></p>}
          {historyLoading ? <p role="status">Cargando escenarios…</p> : history.length > 0 ? <>
          <div className="history-summary">
            <div><span>Análisis recientes (máx. 6)</span><strong>{history.length}</strong></div>
            <div><span>Último perfil</span><strong>{profileNames[history[0].result.risk.profile]}</strong></div>
            <div><span>Horizonte analizado</span><strong>{history[0].result.projection.years} años</strong></div>
          </div>
          <div className="history-grid">
            {history.map((item) => (
              <article key={item.id}>
                <button className="history-open" disabled={loading} onClick={() => openHistory(item)}>
                  <small>{new Date(item.created_at).toLocaleString("es-ES")}</small>
                  <strong>{item.objective}</strong>
                  <span>Perfil {profileNames[item.result.risk.profile]} · Riesgo {item.result.risk.final_score}/100 · {item.result.projection.years} años</span>
                  <b>Ver análisis →</b>
                </button>
                <button className="delete" aria-label="Eliminar escenario" onClick={() => void removeHistory(item.id)}>×</button>
              </article>
            ))}
          </div>
          </> : historyError ? null : <div className="history-empty"><strong>Aún no hay escenarios guardados</strong><p>Genera un análisis y marca la opción de guardarlo para consultarlo más adelante.</p></div>}
        </section>

    </div>
  );
}

function RecoveryExample({ loss }: { loss: number }) {
  const remaining = 100 * (1 - loss / 100);
  const recovery = (100 - remaining) / remaining;
  return <p>Si {euro.format(100)} caen un {loss} %, quedan {euro.format(remaining)}. Para volver al valor inicial, esos {euro.format(remaining)} deben subir un {percent.format(recovery).replace(/\s*%$/, "")} %.</p>;
}

// Presenta las cifras calculadas, las explicaciones y las proyecciones del escenario.
function Results({ plan, snapshot }: { plan: Plan; snapshot: FinancialForm | null }) {
  const central = plan.projection.scenarios.find((item) => item.name === "central")!;
  const maxProjection = Math.max(0, ...plan.projection.scenarios.map((item) => item.final_real_value));
  const sectionTitles = { summary: "Lectura general", health: "Salud financiera", risk: "Perfil de riesgo", allocation: "Distribución", next_step: "Siguiente revisión" };
  return (
    <div className="results">
      <div className="result-head">
        <div><span className="step">Resultado explicable</span><h2>Perfil {profileNames[plan.risk.profile]}</h2></div>
        <button className="print" onClick={() => window.print()}>Imprimir / PDF</button>
      </div>
      <div className="scores">
        <Score label="Salud financiera" value={plan.health.global_score} />
        <Score label="Riesgo asumible" value={plan.risk.final_score} status={profileNames[plan.risk.profile]} />
      </div>

      <div className="metrics">
        <MetricCard label="Excedente mensual" value={euro.format(plan.health.monthly_cash_flow)} />
        <MetricCard label="Tras la aportación" value={euro.format(plan.health.contribution_headroom)} />
        <MetricCard label="Tasa de ahorro" value={precisePercent.format(snapshot ? plan.health.monthly_cash_flow / snapshot.monthly_income : plan.health.savings_rate.value)} />
        <MetricCard label="Fondo restante" value={`${monthNumber.format(plan.health.emergency_months.value)} meses`} />
      </div>

      {plan.health.investment_blocked && <div className="blocking">La inversión queda condicionada hasta corregir las alertas de liquidez.</div>}
      {plan.health.alerts.map((alert) => <p className="alert" key={alert}>⚠ {alert}</p>)}
      {plan.health.positives.map((positive) => <p className="positive" key={positive}>✓ {positive}</p>)}

      <ResultGuidance plan={plan} snapshot={snapshot} />
      <ContextHelp key={JSON.stringify(plan.risk)} topic="result" question="Más ayuda sobre el perfil de riesgo">
        <p>Perfil {profileNames[plan.risk.profile]} · Puntuación final: {plan.risk.final_score}/100.</p>
      </ContextHelp>

      <section className="explanation">
        <div className="explanation-head"><h3>Explicación en lenguaje claro</h3><span className={`source ${plan.explanation_source}`}>{plan.explanation_source === "ollama" ? `LLM local · ${plan.explanation_model}` : "Respaldo determinista"}</span></div>
        {(Object.keys(sectionTitles) as Array<keyof typeof sectionTitles>).map((key) => <div key={key}><strong>{sectionTitles[key]}</strong><p>{plan.explanation_sections[key]}</p></div>)}
      </section>

      <section>
        <h3>Distribución orientativa</h3>
        {plan.allocation.map((item) => <div className="allocation" key={item.asset_class}><div><span>{item.asset_class}</span><div className="bar"><i style={{ width: `${item.weight * 100}%` }} /></div></div><strong>{Math.round(item.weight * 100)} %</strong></div>)}
      </section>

      <section>
        <h3>Proyección a {plan.projection.years} años</h3>
        <p className="caption">Valores reales, descontando la inflación indicada. Capital aportado: <strong>{euro.format(plan.projection.total_contributed)}</strong>.</p>
        <div className="projection-chart">
          {plan.projection.scenarios.map((scenario) => <div className="projection-row" key={scenario.name}><span>{scenario.name}</span><div><i style={{ width: `${maxProjection > 0 ? scenario.final_real_value / maxProjection * 100 : 0}%` }} /></div><strong>{euro.format(scenario.final_real_value)}</strong></div>)}
        </div>
        <div className="projection-summary">
          <MetricCard label="Escenario central" value={euro.format(central.final_real_value)} />
          <MetricCard label="Caída temporal estimada" value={`−${plan.projection.estimated_drawdown_pct} %`} />
          {plan.projection.target_gap !== null && <MetricCard label={plan.projection.target_gap >= 0 ? "Margen sobre el objetivo" : "Distancia al objetivo"} value={euro.format(Math.abs(plan.projection.target_gap))} />}
        </div>
        <p className="method">{plan.projection.methodology}</p>
      </section>

      <p className="disclaimer">{plan.disclaimer}</p>
    </div>
  );
}

function EmptyResult() {
  return <div className="empty"><div className="empty-icon">↗</div><span className="step">Vista previa del resultado</span><h2>Tu análisis aparecerá aquí</h2><p>Completa el cuestionario para generar un diagnóstico personalizado y explicable.</p><div className="empty-features"><span><b>01</b>Cálculos reproducibles</span><span><b>02</b>Escenarios ajustados por inflación</span><span><b>03</b>Explicación mediante LLM local</span></div></div>;
}

function Field({ label, helper, value, onChange, min = 0, max, step = 1, suffix }: { label: string; helper?: string; value: number | null; onChange: (value: string) => void; min?: number; max?: number; step?: number; suffix?: string }) {
  return <label>{label}{helper && <span className="helper">{helper}</span>}<span className="input-wrap"><input required={value !== null} type="number" min={min} max={max} step={step} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />{suffix && <b>{suffix}</b>}</span></label>;
}

function Select({ label, helper, value, options, onChange }: { label: string; helper?: string; value: string; options: string[][]; onChange: (value: string) => void }) {
  return <label>{label}{helper && <span className="helper">{helper}</span>}<select value={value} onChange={(e) => onChange(e.target.value)}>{options.map(([key, text]) => <option value={key} key={key}>{text}</option>)}</select></label>;
}

function Score({ label, value, status }: { label: string; value: number; status?: string }) {
  return <div className="score"><div className="score-ring" style={{ "--score": `${value * 3.6}deg` } as React.CSSProperties}><strong>{value}</strong></div><span>{label}</span><small>{status ? status[0].toUpperCase() + status.slice(1) : value >= 70 ? "Sólido" : value >= 40 ? "Mejorable" : "Atención"}</small></div>;
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return <div className="metric-card"><span>{label}</span><strong>{value}</strong></div>;
}
