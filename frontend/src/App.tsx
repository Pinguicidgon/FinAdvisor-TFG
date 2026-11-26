import { FormEvent, useEffect, useMemo, useState } from "react";

type Metric = { value: number; score: number; status: "good" | "warning" | "critical" };
type Plan = {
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

type StoredPlan = { id: number; objective: string; created_at: string; result: Plan };
type SystemStatus = { api: string; database: string; ollama: "ready" | "unavailable" | "model_missing"; model: string };

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
const euro = { format: (value: number) => `${value.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".")} €` };
const percent = new Intl.NumberFormat("es-ES", { style: "percent", maximumFractionDigits: 1 });
const profileNames: Record<string, string> = {
  conservative: "conservador",
  moderate: "moderado",
  dynamic: "dinámico",
  aggressive: "agresivo",
};

const initial = {
  age: 27,
  monthly_income: 2500,
  monthly_expenses: 1300,
  liquid_savings: 12000,
  total_debt: 0,
  monthly_debt_payments: 0,
  initial_investment: 3000,
  monthly_contribution: 400,
  horizon_years: 15,
  objective: "Crear patrimonio a largo plazo",
  target_amount: 100000,
  annual_inflation_pct: 2,
  knowledge_level: "intermediate",
  loss_reaction: "hold",
  max_temporary_loss_pct: 20,
  income_stability: "high",
  save_result: true,
};

export default function App({ onOpenPlan }: { onOpenPlan?: () => void }) {
  const [form, setForm] = useState(initial);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [history, setHistory] = useState<StoredPlan[]>([]);
  const [system, setSystem] = useState<SystemStatus | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const monthlySurplus = useMemo(
    () => form.monthly_income - form.monthly_expenses - form.monthly_debt_payments,
    [form.monthly_income, form.monthly_expenses, form.monthly_debt_payments],
  );

  useEffect(() => {
    void loadSystem();
    void loadHistory();
  }, []);

  async function loadSystem() {
    try {
      const response = await fetch(`${API_URL}/api/v1/system/status`);
      if (response.ok) setSystem(await response.json());
    } catch {
      setSystem(null);
    }
  }

  async function loadHistory() {
    try {
      const response = await fetch(`${API_URL}/api/v1/plans?limit=6`);
      if (response.ok) setHistory(await response.json());
    } catch {
      setHistory([]);
    }
  }

  const update = (key: keyof typeof form, value: string | boolean) => {
    const numeric = typeof initial[key] === "number";
    setForm((current) => ({ ...current, [key]: numeric ? Number(value) : value }));
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_URL}/api/v1/plans`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        const detail = body?.detail;
        const message = Array.isArray(detail) ? detail.map((item) => item.msg).join(" · ") : detail;
        throw new Error(message || "No se ha podido generar el análisis");
      }
      const result: Plan = await response.json();
      setPlan(result);
      if (form.save_result) void loadHistory();
      requestAnimationFrame(() => document.getElementById("result")?.scrollIntoView({ behavior: "smooth" }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Error inesperado");
    } finally {
      setLoading(false);
    }
  }

  async function removeHistory(id: number) {
    const response = await fetch(`${API_URL}/api/v1/plans/${id}`, { method: "DELETE" });
    if (response.ok) setHistory((items) => items.filter((item) => item.id !== id));
  }

  return (
    <main>
      <header className="hero">
        <div>
          <span className="eyebrow">Trabajo de Fin de Grado · Prototipo académico</span>
          <h1>FinAdvisor</h1>
          <p className="lead">Diagnóstico financiero explicable, perfil de riesgo y proyección por escenarios con un LLM open source ejecutado en local.</p>
        </div>
        <SystemBadge status={system} />
      </header>

      <section className="principle" aria-label="Principio de funcionamiento">
        <strong>Separación de responsabilidades</strong>
        <span>El motor calcula y conserva las cifras. El LLM transforma resultados validados en lenguaje comprensible.</span>
      </section>

      <section className="layout">
        <form onSubmit={submit} noValidate>
          <div className="form-heading">
            <div><span className="step">Cuestionario</span><h2>Tu perfil financiero</h2></div>
            <button className="text-button" type="button" onClick={() => { setForm(initial); setPlan(null); }}>Restablecer</button>
          </div>

          <fieldset>
            <legend>Situación personal y mensual</legend>
            <p className="section-help">Introduce importes netos y una media mensual realista.</p>
            <div className="grid">
              <Field label="Edad" helper="Se utiliza para estimar la capacidad temporal." value={form.age} min={18} max={100} suffix="años" onChange={(v) => update("age", v)} />
              <Select label="Estabilidad de ingresos" helper="Previsibilidad de tus ingresos durante los próximos años." value={form.income_stability} options={[["low","Baja"],["medium","Media"],["high","Alta"]]} onChange={(v) => update("income_stability", v)} />
              <Field label="Ingresos mensuales netos" value={form.monthly_income} suffix="€" onChange={(v) => update("monthly_income", v)} />
              <Field label="Gastos mensuales" helper="Vivienda, alimentación, transporte, ocio y suscripciones." value={form.monthly_expenses} suffix="€" onChange={(v) => update("monthly_expenses", v)} />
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
              <Field label="Ahorro líquido disponible" helper="Dinero accesible en cuentas o efectivo." value={form.liquid_savings} suffix="€" onChange={(v) => update("liquid_savings", v)} />
              <Field label="Inversión inicial" helper="Cantidad que deseas destinar ahora." value={form.initial_investment} suffix="€" onChange={(v) => update("initial_investment", v)} />
              <Field label="Aportación mensual" value={form.monthly_contribution} suffix="€" onChange={(v) => update("monthly_contribution", v)} />
              <Field label="Horizonte temporal" value={form.horizon_years} min={1} max={50} suffix="años" onChange={(v) => update("horizon_years", v)} />
            </div>
          </fieldset>

          <fieldset>
            <legend>Objetivo y tolerancia al riesgo</legend>
            <label className="objective-field">Objetivo financiero<span className="helper">Describe para qué estás construyendo este plan.</span><input required maxLength={200} value={form.objective} onChange={(e) => update("objective", e.target.value)} /></label>
            <div className="grid">
              <Field label="Capital objetivo" helper="Importe deseado en euros actuales." value={form.target_amount} suffix="€" onChange={(v) => update("target_amount", v)} />
              <Field label="Inflación estimada" helper="Se usa para expresar la proyección en poder adquisitivo actual." value={form.annual_inflation_pct} min={0} max={10} step={0.1} suffix="%" onChange={(v) => update("annual_inflation_pct", v)} />
              <Select label="Conocimientos" helper="Experiencia comprendiendo productos, riesgo y diversificación." value={form.knowledge_level} options={[["none","Ninguno"],["basic","Básicos"],["intermediate","Intermedios"],["advanced","Avanzados"]]} onChange={(v) => update("knowledge_level", v)} />
              <Select label="Ante una caída" helper="Qué harías si tu inversión perdiera valor temporalmente." value={form.loss_reaction} options={[["sell_all","Vendería todo"],["sell_part","Vendería una parte"],["hold","Mantendría"],["buy_more","Aumentaría"]]} onChange={(v) => update("loss_reaction", v)} />
              <Select label="Caída temporal soportable" helper="Pérdida máxima que crees poder tolerar sin abandonar el plan." value={String(form.max_temporary_loss_pct)} options={[["5","Hasta un 5 %"],["10","Hasta un 10 %"],["20","Hasta un 20 %"],["30","Hasta un 30 %"],["40","Hasta un 40 %"]]} onChange={(v) => update("max_temporary_loss_pct", v)} />
            </div>
          </fieldset>

          <label className="check"><input type="checkbox" checked={form.save_result} onChange={(e) => update("save_result", e.target.checked)} /><span><strong>Guardar este escenario</strong><small>Se almacena únicamente en la base de datos local del prototipo.</small></span></label>
          <button className="primary" disabled={loading}>{loading ? <><span className="spinner" /> Analizando con el modelo local…</> : "Generar análisis"}</button>
          {loading && <p className="loading-note">La explicación local puede tardar alrededor de un minuto en CPU.</p>}
          {error && <p className="error" role="alert">{error}</p>}
        </form>

        <aside id="result" className={!plan ? "result-empty" : ""}>
          {!plan ? <EmptyResult /> : <Results plan={plan} />}
        </aside>
      </section>

      <section className="history">
          <div className="section-title"><div><span className="step">Persistencia local</span><h2>Escenarios guardados</h2><p className="history-copy">Recupera un análisis anterior para revisar su perfil, proyección y explicación.</p></div><span>{history.length} guardados</span></div>
          {history.length > 0 ? <>
          <div className="history-summary">
            <div><span>Total de análisis</span><strong>{history.length}</strong></div>
            <div><span>Último perfil</span><strong>{profileNames[history[0].result.risk.profile]}</strong></div>
            <div><span>Horizonte analizado</span><strong>{history[0].result.projection.years} años</strong></div>
          </div>
          <div className="history-grid">
            {history.map((item) => (
              <article key={item.id}>
                <button className="history-open" onClick={() => { setPlan(item.result); onOpenPlan?.(); setTimeout(() => document.getElementById("result")?.scrollIntoView({ behavior: "smooth" }), 50); }}>
                  <small>{new Date(item.created_at).toLocaleString("es-ES")}</small>
                  <strong>{item.objective}</strong>
                  <span>Perfil {profileNames[item.result.risk.profile]} · Riesgo {item.result.risk.final_score}/100 · {item.result.projection.years} años</span>
                  <b>Ver análisis →</b>
                </button>
                <button className="delete" aria-label="Eliminar escenario" onClick={() => void removeHistory(item.id)}>×</button>
              </article>
            ))}
          </div>
          </> : <div className="history-empty"><strong>Aún no hay escenarios guardados</strong><p>Genera un análisis y marca la opción de guardarlo para consultarlo más adelante.</p></div>}
        </section>

      <footer>FinAdvisor · Prototipo académico de educación financiera · Los resultados no constituyen asesoramiento profesional.</footer>
    </main>
  );
}

function Results({ plan }: { plan: Plan }) {
  const central = plan.projection.scenarios.find((item) => item.name === "central")!;
  const maxProjection = Math.max(...plan.projection.scenarios.map((item) => item.final_real_value));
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
        <MetricCard label="Tasa de ahorro" value={percent.format(plan.health.savings_rate.value)} />
        <MetricCard label="Fondo restante" value={`${plan.health.emergency_months.value.toFixed(1)} meses`} />
      </div>

      {plan.health.investment_blocked && <div className="blocking">La inversión queda condicionada hasta corregir las alertas de liquidez.</div>}
      {plan.health.alerts.map((alert) => <p className="alert" key={alert}>⚠ {alert}</p>)}
      {plan.health.positives.map((positive) => <p className="positive" key={positive}>✓ {positive}</p>)}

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
          {plan.projection.scenarios.map((scenario) => <div className="projection-row" key={scenario.name}><span>{scenario.name}</span><div><i style={{ width: `${Math.max(8, scenario.final_real_value / maxProjection * 100)}%` }} /></div><strong>{euro.format(scenario.final_real_value)}</strong></div>)}
        </div>
        <div className="projection-summary">
          <MetricCard label="Escenario central" value={euro.format(central.final_real_value)} />
          <MetricCard label="Caída temporal estimada" value={`−${plan.projection.estimated_drawdown_pct} %`} />
          {plan.projection.target_gap !== null && <MetricCard label={plan.projection.target_gap >= 0 ? "Margen sobre el objetivo" : "Distancia al objetivo"} value={euro.format(Math.abs(plan.projection.target_gap))} />}
        </div>
        <p className="method">{plan.projection.methodology}</p>
      </section>

      <details><summary>¿Cómo se ha obtenido el perfil?</summary>{plan.risk.reasons.map((reason) => <p key={reason}>{reason}</p>)}</details>
      <p className="disclaimer">{plan.disclaimer}</p>
    </div>
  );
}

function EmptyResult() {
  return <div className="empty"><div className="empty-icon">↗</div><span className="step">Vista previa del resultado</span><h2>Tu análisis aparecerá aquí</h2><p>Completa el cuestionario para generar un diagnóstico personalizado y explicable.</p><div className="empty-features"><span><b>01</b>Cálculos reproducibles</span><span><b>02</b>Escenarios ajustados por inflación</span><span><b>03</b>Explicación mediante LLM local</span></div></div>;
}

function SystemBadge({ status }: { status: SystemStatus | null }) {
  const ready = status?.ollama === "ready" && status.database === "ok";
  return <div className={`system ${ready ? "ready" : "pending"}`}><i />{ready ? `Sistema local listo · ${status.model}` : status?.ollama === "model_missing" ? "Falta descargar el modelo" : "Comprobando servicios"}</div>;
}

function Field({ label, helper, value, onChange, min = 0, max, step = 1, suffix }: { label: string; helper?: string; value: number; onChange: (value: string) => void; min?: number; max?: number; step?: number; suffix?: string }) {
  return <label>{label}{helper && <span className="helper">{helper}</span>}<span className="input-wrap"><input required type="number" min={min} max={max} step={step} value={value} onChange={(e) => onChange(e.target.value)} />{suffix && <b>{suffix}</b>}</span></label>;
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
