"use client";

import { useState } from "react";

export type ChargeConcept = { code: string; kind: "perception" | "tax" | "interest"; label: string };
export type Charge = { key: number; concept: string; amount: string };

const GROUPS: { kind: ChargeConcept["kind"]; title: string; add: string; hint: string }[] = [
  { kind: "perception", title: "Percepciones", add: "Agregar percepción", hint: "IIBB por provincia, IVA, Ganancias, Sellos." },
  { kind: "tax", title: "Impuestos", add: "Agregar impuesto", hint: "Internos y municipales." },
  { kind: "interest", title: "Intereses", add: "Agregar intereses", hint: "Intereses o recargos por financiación." },
];

const num = (s: string) => { const t = s.trim(); const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t); return Number.isFinite(n) ? n : 0; };

/** Lo que se envía al servidor: solo renglones con concepto e importe mayor a cero. */
export const chargesPayload = (cs: Charge[]) => cs.filter((c) => c.concept && num(c.amount) > 0).map((c) => ({ concept: c.concept, amount: num(c.amount) }));
export const chargesTotal = (cs: Charge[]) => Math.round(cs.reduce((p, c) => p + (num(c.amount) > 0 ? num(c.amount) : 0), 0) * 100) / 100;

/** Tres bloques (percepciones, impuestos, intereses), cada uno con su "+" para sumar conceptos al comprobante. */
export function PurchaseCharges({ concepts, charges, onChange }: { concepts: ChargeConcept[]; charges: Charge[]; onChange: (c: Charge[]) => void }) {
  const [next, setNext] = useState(() => Math.max(0, ...charges.map((c) => c.key)) + 1);
  const kindOf = new Map(concepts.map((c) => [c.code, c.kind]));
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {GROUPS.map((g) => {
        const options = concepts.filter((c) => c.kind === g.kind);
        const rows = charges.filter((c) => kindOf.get(c.concept) === g.kind);
        const used = new Set(rows.map((r) => r.concept));
        const free = options.filter((o) => !used.has(o.code));
        return (
          <div key={g.kind} className="space-y-2 rounded-xl border border-line p-3">
            <div className="flex items-start justify-between gap-2">
              <div><h3 className="text-sm font-semibold">{g.title}</h3><p className="text-xs text-muted">{g.hint}</p></div>
              <button type="button" aria-label={g.add} title={g.add} disabled={free.length === 0}
                onClick={() => { onChange([...charges, { key: next, concept: free[0].code, amount: "" }]); setNext(next + 1); }}
                className="btn-ghost h-8 w-8 shrink-0 justify-center px-0 py-0 text-lg leading-none disabled:opacity-40">+</button>
            </div>
            {rows.length === 0 && <p className="text-xs text-muted">Ninguno.</p>}
            {rows.map((r) => (
              <div key={r.key} className="grid grid-cols-[minmax(0,1fr)_7rem_2rem] items-center gap-2">
                <select value={r.concept} aria-label={g.title} className="field w-full text-sm"
                  onChange={(e) => onChange(charges.map((x) => (x.key === r.key ? { ...x, concept: e.target.value } : x)))}>
                  {options.filter((o) => o.code === r.concept || !used.has(o.code)).map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
                </select>
                <input value={r.amount} inputMode="decimal" placeholder="0,00" aria-label="Importe" className="field w-full text-right text-sm"
                  onChange={(e) => onChange(charges.map((x) => (x.key === r.key ? { ...x, amount: e.target.value } : x)))} />
                <button type="button" className="btn-ghost px-0 py-1.5" aria-label="Quitar" title="Quitar" onClick={() => onChange(charges.filter((x) => x.key !== r.key))}>✕</button>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/** Versión para formularios de edición: guarda los conceptos en un campo oculto (JSON). */
export function PurchaseChargesField({ concepts, initial, name = "charges" }: { concepts: ChargeConcept[]; initial: Charge[]; name?: string }) {
  const [charges, setCharges] = useState<Charge[]>(initial);
  return (<><input type="hidden" name={name} value={JSON.stringify(chargesPayload(charges))} /><PurchaseCharges concepts={concepts} charges={charges} onChange={setCharges} /></>);
}
