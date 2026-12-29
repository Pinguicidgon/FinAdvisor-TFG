// Organiza el portal bancario simulado y la navegación entre sus apartados.

import ContextHelp from "./ContextHelp";
import { useEffect, useState, type ReactNode } from "react";
import Advisor from "./App";
import Faq from "./Faq";
import { accounts, movements, advisorDefaults, totalBalance, monthlyBalance, monthlyOutflows, monthlySurplus, monthlyInvestment } from "./bankData";

type View = "home" | "accounts" | "movements" | "investments" | "advisor" | "history" | "profile" | "faq";
type SystemStatus = { database: string; ollama: "ready" | "unavailable" | "model_missing"; model: string };
const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";
const money = { format: (value: number) => `${value.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".")} €` };
const pages: Record<View, [string, string]> = {
  home: ["Resumen financiero", "Una visión clara de tu situación simulada"], accounts: ["Cuentas", "Saldos y productos del entorno de demostración"],
  movements: ["Movimientos", "Consulta y clasifica la actividad reciente"], investments: ["Inversiones", "Seguimiento educativo de tu cartera simulada"],
  advisor: ["Asesor financiero IA", "Diagnóstico explicable con cálculo determinista y LLM local"], history: ["Historial", "Escenarios guardados en la base de datos local"],
  profile: ["Perfil y privacidad", "Preferencias del prototipo y control de tus datos"],
  faq: ["Preguntas frecuentes", "Educación financiera y funcionamiento del asesor"],
};
const helpQuestions: Record<Exclude<View, "faq">, string> = {
  home: "¿Qué significa el excedente mensual?",
  accounts: "¿Qué saldo usa el asesor como ahorro líquido?",
  movements: "¿De dónde salen los gastos de referencia?",
  investments: "¿Cómo se lee la distribución de la cartera?",
  advisor: "¿Qué significa el horizonte de inversión?",
  history: "¿Qué datos conserva un informe guardado?",
  profile: "¿Cómo se usan los datos de esta demostración?",
};
const menu: [Exclude<View, "faq">, string, string][] = [["home","Inicio","home"],["accounts","Cuentas","wallet"],["movements","Movimientos","list"],["investments","Inversiones","chart"],["advisor","Asesor IA","spark"],["history","Historial","clock"],["profile","Perfil","user"]];

// Mantiene la navegación y el estado de disponibilidad del sistema local.
export default function BankApp() {
  const [view, setView] = useState<View>("home");
  const [open, setOpen] = useState(false);
  const [system, setSystem] = useState<SystemStatus | null | false>(null);
  useEffect(() => {
    const loadStatus = () => fetch(`${API_URL}/api/v1/system/status`).then((response) => response.ok ? response.json() : Promise.reject()).then(setSystem).catch(() => setSystem(false));
    void loadStatus();
    const timer = window.setInterval(loadStatus, 15000);
    return () => window.clearInterval(timer);
  }, []);
  const navigate = (next: View) => { setView(next); setOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); };
  return <div className="bank-shell">
    <aside className={`bank-sidebar ${open ? "open" : ""}`}>
      <div className="bank-brand"><span><Icon name="bank" /></span><div><strong>FinAdvisor</strong><small>Portal financiero</small></div></div>
      <nav aria-label="Secciones de FinAdvisor">{menu.map(([key,label,icon]) => <button key={key} className={view === key || (view === "faq" && key === "advisor") ? "active" : ""} aria-current={view === key || (view === "faq" && key === "advisor") ? "page" : undefined} onClick={() => navigate(key)}><Icon name={icon}/><span>{label}</span></button>)}</nav>
      <div className="demo-box"><strong>Proyecto académico</strong><p>Datos bancarios simulados.</p></div>
      <button type="button" className="side-profile" onClick={() => navigate("profile")} aria-label="Abrir perfil de demostración"><span>RC</span><div><strong>Raúl Cid</strong><small>Perfil académico</small></div></button>
    </aside>
    <div className="bank-main">
      <header className="bank-topbar">
        <button className="nav-toggle" aria-label="Menú de navegación" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="menu"/></button>
        <div><h1>{pages[view][0]}</h1><p>{pages[view][1]}</p></div>
        <div className="top-actions"><SystemStatusBadge status={system}/><button className="top-avatar" onClick={() => navigate("profile")} aria-label="Abrir perfil">RC</button></div>
      </header>
      <main className="bank-content">
        {view === "home" && <Home go={navigate}/>} {view === "accounts" && <Accounts/>} {view === "movements" && <Movements/>}
        {view === "investments" && <Investments go={navigate}/>} {view === "profile" && <Profile/>}
        {view === "faq" && <Faq onOpenAdvisor={() => navigate("advisor")}/>}
        {view === "advisor" && <section className="connected-data advisor-help-link">
          <Icon name="database"/>
          <div><strong>Datos bancarios simulados</strong><p>El cuestionario utiliza los datos de banca como referencia. Si abres un escenario guardado, recupera sus datos originales.</p></div>
          <button type="button" className="bank-primary" onClick={() => navigate("faq")}><Icon name="info"/> Preguntas frecuentes</button>
        </section>}
        {view !== "faq" && <ContextHelp key={view} topic={view} question={helpQuestions[view]}>
          {view === "accounts" && <p>Cuenta Ahorro: {money.format(advisorDefaults.liquid_savings)}.</p>}
          {view === "movements" && <p>Ingresos: {money.format(advisorDefaults.monthly_income)}. Gastos: {money.format(advisorDefaults.monthly_expenses)}. Aportación aparte: {money.format(monthlyInvestment)}.</p>}
        </ContextHelp>}
        <div hidden={view !== "advisor" && view !== "history"} className={`advisor-embed ${view === "history" ? "history-mode" : ""}`}><Advisor onOpenPlan={() => navigate("advisor")}/></div>
      </main>
      <footer className="bank-footer">FinAdvisor · Prototipo académico con datos bancarios simulados · No constituye asesoramiento financiero.</footer>
    </div>
  </div>;
}

function SystemStatusBadge({ status }: { status: SystemStatus | null | false }) {
  const ready = Boolean(status && status.database === "ok" && status.ollama === "ready");
  const label = ready && status ? `Sistema local listo · ${status.model}` : status === false ? "Sistema no disponible" : status?.ollama === "model_missing" ? "Modelo pendiente" : status ? "Servicios parciales" : "Comprobando sistema";
  return <div className={`local-status ${ready ? "ready" : status === false ? "offline" : "checking"}`}><i/>{label}</div>;
}

function Home({ go }: { go: (v: View) => void }) {
  const expenseShare = advisorDefaults.monthly_expenses / advisorDefaults.monthly_income * 100;
  const expensePct = Math.round(expenseShare);
  const nonInvestmentShare = 100 - monthlyInvestment / advisorDefaults.monthly_income * 100;
  return <div className="bank-stack">
  <section className="bank-welcome"><div><h2>Tu situación financiera</h2><p>Consulta tus cuentas y movimientos o abre el asesor para generar un informe.</p></div><button className="bank-primary" onClick={() => go("advisor")}><Icon name="spark"/> Analizar mi situación</button></section>
  <section className="summary-cards"><article className="total-card"><span>Patrimonio financiero total</span><strong>{money.format(totalBalance + 3000)}</strong><small>2 cuentas · 1 cartera simulada</small><p>↗ 4,8 % <em>evolución de demostración</em></p></article><Kpi icon="income" label="Ingresos mensuales" value={money.format(advisorDefaults.monthly_income)} note="Estables" tone="green"/><Kpi icon="expense" label="Gastos mensuales" value={money.format(advisorDefaults.monthly_expenses)} note={`${expensePct} % de ingresos`} tone="sand"/><Kpi icon="save" label="Capacidad de ahorro" value={money.format(monthlySurplus)} note={`${100 - expensePct} % de ingresos`} tone="blue"/></section>
  <section className="bank-two"><Panel title="Evolución del patrimonio" subtitle="Últimos 6 meses · valores simulados" action="Ver cuentas" onAction={() => go("accounts")}><Chart/></Panel><Panel title="Distribución mensual" subtitle="Según los movimientos de noviembre"><div className="donut-layout"><div className="bank-donut" style={{ background: `conic-gradient(#c19a57 0 ${expenseShare}%, #4d8c68 ${expenseShare}% ${nonInvestmentShare}%, #173f2c ${nonInvestmentShare}% 100%)` }}><span><strong>{expensePct} %</strong><small>gastos</small></span></div><div className="bank-legend"><p><i className="lg-expense"/>Gastos <strong>{money.format(advisorDefaults.monthly_expenses)}</strong></p><p><i className="lg-saving"/>Ahorro <strong>{money.format(monthlyBalance)}</strong></p><p><i className="lg-invest"/>Inversión <strong>{money.format(monthlyInvestment)}</strong></p></div></div></Panel></section>
  <section className="bank-two"><Panel title="Mis productos" subtitle="Resumen de posiciones" action="Ver todos" onAction={() => go("accounts")}><div className="product-list">{accounts.map(a => <div className="product" key={a.name}><span><Icon name="wallet"/></span><div><strong>{a.name}</strong><small>{a.iban}</small></div><b>{money.format(a.amount)}</b></div>)}<div className="product"><span className="investment"><Icon name="chart"/></span><div><strong>Cartera de inversión</strong><small>Perfil moderado · simulada</small></div><b>3.000 €</b></div></div></Panel><Panel title="Últimos movimientos" subtitle="Cuenta principal" action="Ver todos" onAction={() => go("movements")}><MovementList data={movements.slice(0,4)}/></Panel></section>

</div>; }

function Accounts() { return <div className="bank-stack"><section className="bank-notice"><Icon name="shield"/><div><strong>Información de demostración</strong><p>Los saldos, identificadores y productos son ficticios y contextualizan el funcionamiento del asesor.</p></div></section><section className="account-cards">{accounts.map((a,i) => <article className={a.theme} key={a.name}><div><span>{a.type}</span><b>{i ? "AHORRO" : "PRINCIPAL"}</b></div><h2>{a.name}</h2><p>{a.iban}</p><small>Saldo disponible</small><strong>{money.format(a.amount)}</strong><em>FIN ···· {i ? "1048" : "4821"}</em></article>)}</section><section className="bank-two"><Panel title="Actividad de la cuenta principal" subtitle="Movimientos más recientes"><MovementList data={movements.slice(0,6)}/></Panel><Panel title="Resumen de liquidez" subtitle="Disponibilidad inmediata"><div className="liquidity"><p><span>Cuenta corriente</span><strong>{money.format(totalBalance - advisorDefaults.liquid_savings)}</strong></p><p><span>Ahorro líquido</span><strong>{money.format(advisorDefaults.liquid_savings)}</strong></p><p className="liquid-total"><span>Total disponible</span><strong>{money.format(totalBalance)}</strong></p><small>El asesor precarga el saldo de Cuenta Ahorro como ahorro líquido. Puedes ajustarlo antes de generar el informe.</small></div></Panel></section></div>; }

function Movements() { const [filter,setFilter] = useState("Todos"); const filters=["Todos","Ingresos","Vivienda","Alimentación","Inversión","Ocio"]; const shown=filter === "Todos" ? movements : movements.filter(m => m[2] === filter); return <div className="bank-stack"><section className="movement-kpis"><div><span>Balance del mes</span><strong className="green-text">{money.format(monthlyBalance)}</strong><small>Según las operaciones visibles de la demo</small></div><div><span>Ingresos</span><strong>{money.format(advisorDefaults.monthly_income)}</strong></div><div><span>Salidas registradas</span><strong>{money.format(-monthlyOutflows)}</strong><small>Gastos para el asesor: {money.format(advisorDefaults.monthly_expenses)}. La aportación a cartera se cuenta aparte.</small></div></section><Panel title="Actividad reciente" subtitle="Noviembre de 2026 · datos simulados"><div className="movement-filters">{filters.map(f => <button className={filter === f ? "active" : ""} onClick={() => setFilter(f)} key={f}>{f}</button>)}</div>{shown.length ? <MovementList data={shown}/> : <p className="no-data">No hay operaciones en esta categoría.</p>}</Panel></div>; }

function Investments({ go }: { go: (v: View) => void }) { const allocation:[[string,number],[string,number],[string,number],[string,number]]=[["Renta fija",45],["Renta variable global",40],["Liquidez",10],["Activos diversificadores",5]]; return <div className="bank-stack"><section className="investment-head"><div><span>Cartera educativa simulada</span><h2>3.000,00 €</h2><p>Perfil de referencia: <strong>moderado</strong></p><small>La rentabilidad mostrada tiene fines de interfaz y no representa resultados reales.</small></div><div className="return-ring"><span><strong>+2,6 %</strong><small>variación demo</small></span></div></section><section className="bank-two"><Panel title="Distribución de la cartera" subtitle="Asignación orientativa actual"><div className="allocation-demo">{allocation.map(([n,v]) => <div key={n}><span>{n}</span><b>{v} %</b><i><em style={{width:`${v}%`}}/></i></div>)}</div></Panel><Panel title="Posiciones simuladas" subtitle="Valor actual de referencia"><div className="positions">{allocation.map(([n,v]) => <div key={n}><span>{n[0]}</span><div><strong>{n}</strong><small>{v}% de la cartera</small></div><b>{money.format(3000*v/100)}</b></div>)}</div></Panel></section><section className="plan-banner"><div><h2>Consultar al asesor</h2><p>Calcula tu capacidad financiera, tolerancia a las pérdidas y horizonte antes de interpretar una distribución orientativa.</p></div><button className="bank-primary" onClick={() => go("advisor")}><Icon name="spark"/> Revisar con el asesor</button></section><section className="bank-legal"><Icon name="info"/><p>Esta sección forma parte de un prototipo académico. No permite contratar productos, introducir órdenes ni operar en mercados reales.</p></section></div>; }

function Profile() { return <div className="bank-stack"><section className="profile-hero"><span>RC</span><div><small>Perfil de demostración</small><h2>Raúl Cid</h2><p>Usuario del prototipo académico FinAdvisor</p></div><b>DEMO</b></section><section className="bank-two"><Panel title="Datos personales simulados" subtitle="Información utilizada en la experiencia"><div className="detail-list"><p><span>Nombre</span><strong>Raúl Cid</strong></p><p><span>Edad de referencia</span><strong>27 años</strong></p><p><span>Objetivo principal</span><strong>Crear patrimonio</strong></p><p><span>Residencia</span><strong>España</strong></p></div></Panel><Panel title="Privacidad y arquitectura" subtitle="Ejecución controlada en local"><div className="security-list"><p><Icon name="server"/><span><strong>LLM local</strong><small>llama3.2:3b mediante Ollama</small></span></p><p><Icon name="database"/><span><strong>Persistencia local</strong><small>PostgreSQL en contenedor Docker</small></span></p><p><Icon name="shield"/><span><strong>Sin operaciones reales</strong><small>Sin conexión con entidades bancarias</small></span></p></div></Panel></section><section className="architecture"><span>ARQUITECTURA EXPLICABLE</span><h2>Control de las cifras y del lenguaje</h2><div><article><b>01</b><strong>Motor financiero</strong><p>Valida y calcula salud, riesgo, distribución y escenarios.</p></article><article><b>02</b><strong>LLM open source</strong><p>Transforma resultados ya calculados en una explicación comprensible.</p></article><article><b>03</b><strong>Usuario</strong><p>Revisa los supuestos, las limitaciones y conserva la decisión final.</p></article></div></section></div>; }

function Panel({title,subtitle,action,onAction,children}:{title:string;subtitle?:string;action?:string;onAction?:()=>void;children:ReactNode}) { return <section className="bank-panel"><header><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{action && <button onClick={onAction}>{action} →</button>}</header>{children}</section>; }
function Kpi({icon,label,value,note,tone}:{icon:string;label:string;value:string;note:string;tone:string}) { return <article className="bank-kpi"><span className={tone}><Icon name={icon}/></span><div><small>{label}</small><strong>{value}</strong><em>{note}</em></div></article>; }
function MovementList({data}:{data:readonly (readonly [string,string,string,number,string])[]}) { return <div className="bank-movements">{data.map(([date,title,category,amount,letter]) => <div key={`${date}-${title}`}><span>{letter}</span><div><strong>{title}</strong><small>{category} · {date}</small></div><b className={amount>0 ? "incoming" : ""}>{amount>0?"+":"−"}{money.format(Math.abs(amount))}</b></div>)}</div>; }
function Chart() { return <div className="bank-chart"><strong>19.895 € <small>noviembre</small></strong><svg viewBox="0 0 620 180" preserveAspectRatio="none"><defs><linearGradient id="bankArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#28724b" stopOpacity=".25"/><stop offset="1" stopColor="#28724b" stopOpacity="0"/></linearGradient></defs><path className="area" d="M0 148 C75 145 92 126 150 130 S245 99 310 106 S408 72 465 82 S545 38 620 42 L620 180 L0 180Z"/><path className="line" d="M0 148 C75 145 92 126 150 130 S245 99 310 106 S408 72 465 82 S545 38 620 42"/><circle cx="620" cy="42" r="5"/></svg><div><span>jun</span><span>jul</span><span>ago</span><span>sep</span><span>oct</span><span>nov</span></div></div>; }
function Icon({name}:{name:string}) { const p:Record<string,ReactNode>={home:<><path d="M3 11 12 3l9 8"/><path d="M5 10v11h14V10M9 21v-7h6v7"/></>,wallet:<><path d="M4 6h15a2 2 0 0 1 2 2v11H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14v3"/><path d="M16 12h5"/></>,list:<><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></>,chart:<><path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/></>,spark:<><path d="m12 3 1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/></>,clock:<><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,user:<><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,menu:<path d="M4 7h16M4 12h16M4 17h16"/>,bank:<><path d="M4 10h16M6 10v8m4-8v8m4-8v8m4-8v8M3 21h18M12 3l9 4H3l9-4Z"/></>,income:<><path d="M12 20V4m0 0-4 4m4-4 4 4"/></>,expense:<><path d="M12 4v16m0 0-4-4m4 4 4-4"/></>,save:<><circle cx="12" cy="12" r="9"/><path d="M8 12h8M12 8v8"/></>,shield:<><path d="M12 3 4 6v5c0 5 3.4 8.5 8 10 4.6-1.5 8-5 8-10V6l-8-3Z"/><path d="m9 12 2 2 4-5"/></>,info:<><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></>,server:<><rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01"/></>,database:<><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7"/></>}; return <svg className="bank-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{p[name]??p.info}</svg>; }
