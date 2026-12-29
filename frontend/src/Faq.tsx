// Presenta las preguntas frecuentes, su búsqueda y el filtro por categorías.

import { useState } from "react";

type Question = { question: string; answer: string };
type Category = { title: string; questions: Question[] };

// Contenido educativo de referencia, independiente de Ollama y del escenario del usuario.
const categories: Category[] = [
  {
    title: "Salud financiera",
    questions: [
      { question: "¿Qué es el excedente mensual?", answer: "Es el dinero que queda al restar a los ingresos los gastos habituales y las cuotas de deuda. El asesor muestra también lo que quedaría después de la aportación mensual propuesta. Si ese importe es negativo, la aportación no encaja en el presupuesto del escenario." },
      { question: "¿Qué es la tasa de ahorro?", answer: "Indica qué parte de los ingresos queda después de pagar gastos y cuotas de deuda, antes de la aportación prevista. Por ejemplo, si ingresas 2.000 € y estos pagos suman 1.600 €, el excedente son 400 € y la tasa de ahorro es del 20 %." },
      { question: "¿Qué es un fondo de emergencia?", answer: "Es una reserva líquida para imprevistos o periodos sin ingresos. FinAdvisor divide el ahorro restante tras la inversión inicial entre los gastos y cuotas mensuales. El simulador utiliza tres meses como mínimo y seis como referencia; son criterios de su modelo, no límites universales." },
      { question: "¿Cuándo se condiciona la inversión?", answer: "En FinAdvisor ocurre si el excedente no es positivo, la aportación supera el excedente o el fondo restante cubre menos de tres meses. El perfil se limita al conservador y las proyecciones continúan siendo simulaciones del plan introducido, no indicaciones de invertir." },
      { question: "¿Qué mide la carga de deuda?", answer: "Relaciona las cuotas mensuales de deuda con los ingresos. No equivale al saldo total pendiente. La carga de deuda afecta a la puntuación de salud financiera y una proporción elevada genera una alerta." },
    ],
  },
  {
    title: "Riesgo e inversión",
    questions: [
      { question: "¿Qué diferencia hay entre capacidad y tolerancia al riesgo?", answer: "La capacidad describe cuánto riesgo permite la situación financiera: salud, horizonte, estabilidad de ingresos y edad. La tolerancia refleja la disposición declarada ante pérdidas, los conocimientos, el plazo y la caída soportable. FinAdvisor parte de la puntuación menor y aplica restricciones adicionales de liquidez y de pérdida." },
      { question: "¿Qué significan los cuatro perfiles de riesgo?", answer: "Conservador (menos de 35 puntos), moderado (35–59), dinámico (60–79) y agresivo (80–100) son categorías internas del simulador. Los perfiles de mayor riesgo tienen mayor exposición orientativa a renta variable, pero también pueden experimentar caídas mayores. Ninguno es mejor por definición." },
      { question: "¿Qué supone una caída temporal?", answer: "Si una inversión de 100 € pierde un 20 %, pasa a valer 80 €. Para volver a 100 €, los 80 € tendrían que aumentar un 25 %. La recuperación no está garantizada y una pérdida real puede superar las hipótesis del simulador." },
      { question: "¿Qué es la diversificación?", answer: "Consiste en repartir la exposición entre distintos activos para no depender exclusivamente de uno. Puede reducir determinados riesgos, pero no evita las pérdidas. Los porcentajes de FinAdvisor son orientativos, no instrucciones para contratar productos." },
      { question: "¿Qué son la liquidez, la renta fija y la renta variable?", answer: "La liquidez agrupa recursos de acceso relativamente sencillo; la renta fija representa instrumentos de deuda, cuyo valor también puede caer; la renta variable representa participaciones en empresas y puede fluctuar significativamente. Los activos diversificadores agrupan otras exposiciones dentro de la simulación." },
    ],
  },
  {
    title: "Proyecciones y objetivos",
    questions: [
      { question: "¿Qué es el interés compuesto?", answer: "Es el efecto de acumular rendimientos sobre el capital inicial y sobre rendimientos anteriores. FinAdvisor aplica hipótesis de rentabilidad y nuevas aportaciones para ilustrar este efecto a lo largo del horizonte. Los rendimientos reales también pueden ser negativos." },
      { question: "¿Por qué hay tres escenarios?", answer: "El prudente, central y favorable utilizan hipótesis distintas de rentabilidad para comparar resultados posibles. No son probabilidades, predicciones ni un rango garantizado. Incluso el escenario prudente no representa necesariamente el peor resultado real." },
      { question: "¿Cuál es la diferencia entre valor nominal y real?", answer: "El valor nominal es el importe calculado al final del plazo. El valor real lo expresa en poder adquisitivo actual descontando la inflación indicada. Por eso el objetivo del formulario se introduce en euros actuales y se compara con el escenario central real." },
      { question: "¿Qué significa la distancia al objetivo?", answer: "Es la diferencia entre el capital objetivo y el valor real del escenario central cuando este no llega al objetivo. Puedes comparar el efecto de un plazo distinto, una aportación que encaje en el presupuesto o un objetivo diferente, sin asumir que una rentabilidad mayor esté garantizada." },
    ],
  },
  {
    title: "Cómo funciona FinAdvisor",
    questions: [
      { question: "¿La inteligencia artificial calcula mi resultado?", answer: "No. El motor determinista calcula la salud financiera, las puntuaciones de riesgo, los pesos y las proyecciones. Ollama puede redactar una explicación cualitativa; su respuesta se comprueba por estructura, longitud y ausencia de cifras generadas. Si falla, se utiliza un texto determinista. Estas comprobaciones no garantizan la exactitud de cada frase del modelo." },
      { question: "¿Puedo cambiar los datos del historial?", answer: "Al abrir un escenario se recuperan su cuestionario original y su resultado almacenado. Si modificas los datos, el resultado anterior permanece identificado hasta generar otro análisis. Guardar el nuevo crea otro registro; no sobrescribe el anterior." },
      { question: "¿Se conecta FinAdvisor con mi banco?", answer: "No. Las cuentas, los movimientos y la cartera del portal son simulados. Los escenarios seleccionados para guardar se almacenan en la base de datos del entorno. No se ejecutan transacciones ni se solicitan credenciales bancarias." },
      { question: "¿El resultado es una recomendación financiera profesional?", answer: "No. FinAdvisor es un prototipo académico de educación financiera. Sus perfiles, umbrales y rentabilidades son hipótesis del modelo, no una evaluación regulada ni una garantía de resultados." },
    ],
  },
];

// Normaliza tildes y mayúsculas para facilitar la búsqueda de preguntas.
const normalize = (value: string) => value.toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export default function Faq({ onOpenAdvisor }: { onOpenAdvisor: () => void }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Todas");
  const needle = normalize(query.trim());
  const shown = categories
    .filter((group) => category === "Todas" || group.title === category)
    .map((group) => ({
      ...group,
      questions: group.questions.filter(({ question, answer }) =>
        normalize(`${question} ${answer}`).includes(needle)),
    }))
    .filter((group) => group.questions.length);

  return <div className="bank-stack faq">
    <section className="bank-panel faq-intro">
      <div className="faq-heading"><h2>Entiende tus finanzas</h2><button type="button" className="text-button" onClick={onOpenAdvisor}>← Volver al asesor</button></div>
      <p>Consulta conceptos de ahorro, riesgo, inversión y el funcionamiento del asesor antes de interpretar tu resultado.</p>
      <label htmlFor="faq-search">Buscar una pregunta</label>
      <input id="faq-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Por ejemplo: fondo de emergencia" />
      <div className="movement-filters" aria-label="Categorías de preguntas">
        {["Todas", ...categories.map((group) => group.title)].map((title) =>
          <button type="button" className={category === title ? "active" : ""} aria-pressed={category === title} key={title} onClick={() => setCategory(title)}>{title}</button>)}
      </div>
    </section>
    {shown.map((group) => <section key={group.title} className="bank-panel faq-group">
      <h2>{group.title}</h2>
      {group.questions.map(({ question, answer }) => <details key={question}>
        <summary>{question}</summary><p>{answer}</p>
      </details>)}
    </section>)}
    {!shown.length && <section className="bank-panel"><p role="status">No hemos encontrado preguntas. Prueba otro término o selecciona todas las categorías.</p><button className="text-button" onClick={() => { setQuery(""); setCategory("Todas"); }}>Limpiar búsqueda</button></section>}
    <section className="plan-banner">
      <div><h2>Realiza tu análisis financiero</h2><p>Descubre tu perfil de riesgo y analiza tu situación financiera.</p></div>
      <button className="bank-primary" onClick={onOpenAdvisor}>Ir al asesor</button>
    </section>
  </div>;
}
