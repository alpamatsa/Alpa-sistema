"use client";

import { useActionState } from "react";
import { createTokenAction } from "@/modules/logistics/actions";

export function TokenForm() {
  const [state, run, pending] = useActionState(createTokenAction, { error: null, token: null });
  return (
    <form action={run} className="glass space-y-3 rounded-2xl p-4">
      <label className="block space-y-1.5 text-sm font-medium">Nombre del código
        <input name="name" required maxLength={80} placeholder="Ej.: Apps Script de logística" className="field w-full max-w-md font-normal" /></label>
      <button type="submit" disabled={pending} className="btn-primary">{pending ? "Generando…" : "Generar código"}</button>
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      {state.token && (
        <div className="space-y-1.5 rounded-xl border border-line p-3">
          <p className="text-sm font-medium">Copiá este código ahora: no se vuelve a mostrar.</p>
          <input readOnly value={state.token} onFocus={(e) => e.currentTarget.select()} className="field w-full font-mono text-xs" aria-label="Código de conexión" />
          <p className="text-xs text-muted">Pegalo en las propiedades del script como ALPA_TOKEN. No lo compartas por chat ni por mail.</p>
        </div>
      )}
    </form>
  );
}
