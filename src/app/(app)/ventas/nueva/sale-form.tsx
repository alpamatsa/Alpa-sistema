"use client";

import { useActionState, useState } from "react";
import { createSaleAction, type SaleState } from "@/modules/sales/create";
import { ComboBox } from "@/shared/ui/combo-box";
import { PurchaseLines, blankLine, linesPayload, type PLine } from "@/shared/ui/purchase-lines";

type Customer = { party_id: string; name: string; customer_code: string | null; cuit: string | null; locality: string | null };
const lbl = "block space-y-1.5 text-sm font-medium";

export function SaleForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState<SaleState, FormData>(createSaleAction, { error: null });
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [text, setText] = useState("");
  const [lines, setLines] = useState<PLine[]>([blankLine(1)]);
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState("");
  const payload = JSON.stringify({ customer_id: customer?.party_id ?? "", sale_date: date, notes,
    lines: linesPayload(lines).map(({ unit_cost: _c, ...l }) => l) });

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="payload" value={payload} />
      <section className="glass relative z-30 space-y-4 rounded-2xl p-5">
        <h2 className="text-base font-semibold">Cliente</h2>
        {customer ? (
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-line p-3 text-sm">
            <div><div className="font-medium">{customer.name} <span className="font-mono text-xs text-muted">{customer.customer_code}</span></div>
              <div className="text-muted">{[customer.cuit, customer.locality].filter(Boolean).join(" · ") || "Sin más datos cargados"}</div></div>
            <button type="button" className="btn-ghost py-1.5" onClick={() => { setCustomer(null); setText(""); }}>Cambiar</button>
          </div>
        ) : (
          <ComboBox<Customer> endpoint="/api/buscar/clientes" value={text} onText={setText} onPick={setCustomer} placeholder="Buscar cliente por nombre, código o CUIT…" className="max-w-xl"
            render={(c) => <><span className="font-medium">{c.name}</span> <span className="font-mono text-xs text-muted">{c.customer_code}</span>{c.locality && <span className="text-xs text-muted"> · {c.locality}</span>}</>} />
        )}
        <label className={`${lbl} max-w-xs`}>Fecha<input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="field w-full font-normal" /></label>
      </section>

      <section className="glass relative z-20 rounded-2xl p-5">
        <h2 className="mb-3 text-base font-semibold">Productos</h2>
        <PurchaseLines lines={lines} onChange={setLines} sale />
      </section>

      <section className="glass rounded-2xl p-5">
        <label className={lbl}>Notas<textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="field w-full font-normal" /></label>
      </section>

      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <div className="flex justify-end gap-3">
        <a href="/ventas" className="btn-ghost">Cancelar</a>
        <button type="submit" disabled={pending || !customer} className="btn-primary">{pending ? "Guardando…" : "Guardar venta"}</button>
      </div>
    </form>
  );
}
