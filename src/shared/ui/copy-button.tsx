"use client";

import { useState } from "react";

/** Copia un texto al portapapeles (mensaje listo para pegar en WhatsApp). */
export function CopyButton({ text, label = "Copiar mensaje" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2500); } catch { setDone(false); }
  }
  return <button type="button" onClick={copy} className="btn-primary">{done ? "¡Copiado!" : label}</button>;
}
