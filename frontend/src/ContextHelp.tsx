// Muestra ayuda contextual bajo demanda con explicaciones breves, ejemplos o detalles.

import { useState, type ReactNode } from "react";

type Mode = "brief" | "detail" | "example";
export type Topic = "home" | "accounts" | "movements" | "investments" | "advisor" | "history" | "profile" | "loss" | "result";
const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export default function ContextHelp({ topic, question, children }: { topic: Topic; question: string; children?: ReactNode }) {
  const [answer, setAnswer] = useState<{ text: string; source?: string } | null>(null);
  const [loading, setLoading] = useState(false);

  // Solicita el tipo de ayuda elegido al servicio contextual del backend.
  async function ask(mode: Mode) {
    setLoading(true);
    setAnswer(null);
    try {
      const response = await fetch(`${API_URL}/api/v1/guidance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, mode }),
      });
      if (!response.ok) throw new Error();
      setAnswer(await response.json());
    } catch {
      setAnswer({ text: "No se pudo cargar la explicación. Puedes volver a solicitarla." });
    } finally {
      setLoading(false);
    }
  }

  return <details className="context-help">
    <summary>{question}</summary>
    {children && <div className="context-facts">{children}</div>}
    <div className="context-actions">
      <button type="button" disabled={loading} onClick={() => void ask("brief")}>Explicación breve</button>
      <button type="button" disabled={loading} onClick={() => void ask("example")}>Ver un ejemplo</button>
      <button type="button" disabled={loading} onClick={() => void ask("detail")}>Más detalle</button>
    </div>
    <div aria-live="polite">
      {loading && <p>Preparando la explicación…</p>}
      {answer && <p>{answer.text}{answer.source && <small className="context-source">{answer.source === "ollama" ? "Modelo local" : "Guía de referencia"}</small>}</p>}
    </div>
  </details>;
}
