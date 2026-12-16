"use client";

import { useState } from "react";

export type Concept = { key: string; label: string };

/** Importes como lista de conceptos: elegis el concepto (IVA 21 %, percepcion, etc.) y el importe. */
export function AmountRows({ concepts, initial }: { concepts: Concept[]; initial: { key: string; amount: string }[] }) {
  const [rows, setRows] = useState(() => initial.map((r, i) => ({ ...r, id: i })));
  const [next, setNext] = useState(initial.length);
  const used = new Set(rows.map((r) => r.key));
  const free = concepts.filter((c) => !used.has(c.key));
  return (
    <div className="space-y-2 sm:col-span-2">
      {rows.length === 0 && <p className="text-sm text-muted">Sin importes cargados.</p>}
      {rows.map((r) => (
        <div key={r.id} className="grid grid-cols-[minmax(0,1fr)_9rem_2.5rem] items-center gap-2">
          <select name="row_key" value={r.key} className="field w-full" onChange={(e) => setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, key: e.target.value } : x)))}>
            {concepts.filter((c) => c.key === r.key || !used.has(c.key)).map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
          <input name="row_amount" value={r.amount} inputMode="decimal" className="field w-full text-right" aria-label={`Importe de ${r.key}`}
            onChange={(e) => setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, amount: e.target.value } : x)))} />
          <button type="button" className="btn-ghost px-0 py-2" aria-label="Quitar concepto" title="Quitar concepto" onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}>✕</button>
        </div>
      ))}
      {free.length > 0 && (
        <button type="button" className="btn-ghost" onClick={() => { setRows((rs) => [...rs, { key: free[0].key, amount: "", id: next }]); setNext(next + 1); }}>Agregar concepto</button>
      )}
    </div>
  );
}
