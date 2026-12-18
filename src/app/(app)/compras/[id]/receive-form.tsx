"use client";

import { useActionState } from "react";
import { receivePurchaseAction } from "@/modules/purchases/receive";
import type { FormState } from "@/shared/ui/edit-form";

export type ReceiveLine = { id: string; code: string; description: string; ordered: number; received: number };
const q = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 4 });

export function ReceiveForm({ docId, lines, warehouses, today }: { docId: string; lines: ReceiveLine[]; warehouses: { id: string; name: string }[]; today: string }) {
  const [state, run, pending] = useActionState<FormState, FormData>(receivePurchaseAction.bind(null, docId), { error: null, ok: false });
  return (
    <form action={run} className="space-y-4">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-muted"><th className="py-1.5 pr-3 font-medium">Producto</th><th className="px-3 text-right font-medium">Comprado</th><th className="px-3 text-right font-medium">Recibido</th><th className="px-3 text-right font-medium">Falta</th><th className="pl-3 text-right font-medium">Recibo ahora</th></tr></thead>
          <tbody>
            {lines.map((l) => {
              const pend = Math.max(0, l.ordered - l.received);
              return (
                <tr key={l.id} className="border-t border-line">
                  <td className="py-2 pr-3"><span className="font-mono text-xs text-muted">{l.code}</span> {l.description}</td>
                  <td className="px-3 text-right">{q(l.ordered)}</td><td className="px-3 text-right">{q(l.received)}</td>
                  <td className={`px-3 text-right ${pend === 0 ? "text-emerald-600 dark:text-emerald-400" : ""}`}>{pend === 0 ? "Completo" : q(pend)}</td>
                  <td className="pl-3 text-right"><input name={`qty_${l.id}`} inputMode="decimal" defaultValue={pend > 0 ? String(pend).replace(".", ",") : ""} placeholder="0" aria-label={`Cantidad recibida de ${l.description}`} className="field w-28 py-1.5 text-right" /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <label className="block space-y-1.5 text-sm font-medium">Depósito
          <select name="warehouse_id" defaultValue={warehouses.find((w) => /escobar/i.test(w.name))?.id ?? warehouses[0]?.id} className="field w-full font-normal">{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
        <label className="block space-y-1.5 text-sm font-medium">Fecha de recepción<input type="date" name="date" defaultValue={today} className="field w-full font-normal" /></label>
        <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="confirm" /> Confirmo que esta mercadería llegó al depósito</label>
        <button type="submit" disabled={pending} className="btn-primary">{pending ? "Guardando…" : "Recibir mercadería"}</button>
      </div>
      <p className="text-xs text-muted">Se puede recibir en partes. Las cantidades se cargan en la unidad de stock del producto (pendiente de validación). Para corregir una recepción cargada de más, poné la cantidad en negativo.</p>
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      {state.ok && !state.error && <p role="status" className="text-sm text-emerald-600 dark:text-emerald-400">Recepción guardada: el stock ya se actualizó.</p>}
    </form>
  );
}
