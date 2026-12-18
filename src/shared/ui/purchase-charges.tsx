"use client";

import { useState } from "react";

export type ChargeConcept = { code: string; kind: "perception" | "tax" | "interest"; label: string };
export type Charge = { key: number; concept: string; amount: string };

const GROUPS: { kind: ChargeConcept["kind"]; title: string; single: string; hint: string }[] = [
  { kind: "perception", title: "Percepciones", single: "Percepción", hint: "IIBB por provincia, IVA, Ganancias, Sellos." },
  { kind: "tax", title: "Impuestos", single: "Impuesto", hint: "Internos y municipales." },
  { kind: "interest", title: "Intereses", single: "Intereses", hint: "Intereses o recargos por financiación." },
];

const num = (s: string) => { const t = s.trim(); const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t); return Number.isFinite(n) ? n : 0; };

/** Lo que se envía al servidor: solo renglones con concepto e importe mayor a cero. */
export const chargesPayload = (cs: Charge[]) => cs.filter((c) => c.concept && num(c.amount) > 0).map((c) => ({ concept: c.concept, amount: num(c.amount) }));
export const chargesTotal = (cs: Charge[]) => Math.round(cs.reduce((p, c) => p + (num(c.amount) > 0 ? num(c.amount) : 0), 0) * 100) / 100;

/** Tres botones "+" (percepción, impuesto, intereses): cada uno suma un renglón al comprobante. Los renglones quedan en una lista compacta. */
export function PurchaseCharges({ concepts, charges, onChange, part }: { concepts: ChargeConcept[]; charges: Charge[]; onChange: (c: Charge[]) => void; part?: "rows" | "buttons" }) {
  const next = Math.max(0, ...charges.map((c) => c.key)) + 1;
  const kindOf = new Map(concepts.map((c) => [c.code, c.kind]));
  const used = new Set(charges.map((c) => c.concept));
  return (
    <div className="space-y-2">
      {part !== "rows" && <div className="flex flex-wrap items-center gap-2">
        {GROUPS.map((g) => {
          const free = concepts.filter((c) => c.kind === g.kind && !used.has(c.code));
          return (
            <button key={g.kind} type="button" disabled={free.length === 0} title={g.hint}
              onClick={() => { onChange([...charges, { key: next, concept: free[0].code, amount: "" }]); }}
              className="btn-ghost py-1.5 text-sm disabled:opacity-40">+ {g.single}</button>
          );
        })}
      </div>}
      {part !== "buttons" && charges.map((r) => {
        const kind = kindOf.get(r.concept) ?? "perception";
        const group = GROUPS.find((g) => g.kind === kind)!;
        const options = concepts.filter((o) => o.kind === kind && (o.code === r.concept || !used.has(o.code)));
        return (
          <div key={r.key} className="grid grid-cols-[minmax(0,1fr)_8rem_2rem] items-center gap-2 ">
            <select value={r.concept} aria-label={group.title} className="field w-full text-sm"
              onChange={(e) => onChange(charges.map((x) => (x.key === r.key ? { ...x, concept: e.target.value } : x)))}>
              {options.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
            </select>
            <input value={r.amount} inputMode="decimal" placeholder="0,00" aria-label={`Importe de ${group.single}`} className="field w-full text-right text-sm"
              onChange={(e) => onChange(charges.map((x) => (x.key === r.key ? { ...x, amount: e.target.value } : x)))} />
            <button type="button" className="btn-ghost px-0 py-1.5" aria-label="Quitar" title="Quitar" onClick={() => onChange(charges.filter((x) => x.key !== r.key))}>✕</button>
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
