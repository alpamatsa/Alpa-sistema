"use client";

import { useState } from "react";

export type RemitoLineRow = { id: string; code: string; description: string; sold: number; done: number; pending: number };
const qty = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 4 });
const inp = "field w-full font-normal";

/** Renglones del remito: se puede cambiar el texto del producto, la cantidad y quitar lo que no viaja (servicios, colocación, etc.). */
export function RemitoLines({ rows }: { rows: RemitoLineRow[] }) {
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setRemoved((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const open = rows.filter((r) => r.pending > 0);
  const shown = open.filter((r) => !removed.has(r.id));
  const gone = open.filter((r) => removed.has(r.id));
  return (
    <section className="glass space-y-3 rounded-2xl p-5">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-muted"><th className="py-2 pr-3">Código</th><th className="pr-3">Producto</th><th className="pr-3">Observaciones</th><th className="pr-3 text-right">Vendido / remitido</th><th className="pr-3">Cantidad</th><th><span className="sr-only">Quitar</span></th></tr></thead>
          <tbody>{shown.map((l) => (
            <tr key={l.id} className="border-t border-line align-top">
              <td className="py-2 pr-3 font-mono text-xs">{l.code}</td>
              <td className="pr-3"><input name={`d_${l.id}`} defaultValue={l.description} aria-label="Producto" className={`${inp} min-w-56`} /></td>
              <td className="pr-3"><input name={`o_${l.id}`} aria-label="Observaciones" className={`${inp} min-w-40`} /></td>
              <td className="whitespace-nowrap pr-3 text-right text-muted">{qty(l.sold)} / {qty(l.done)}</td>
              <td className="pr-3"><input name={`q_${l.id}`} inputMode="decimal" defaultValue={qty(l.pending)} aria-label={`Cantidad de ${l.description}`} className={`${inp} w-24 text-right`} /></td>
              <td><button type="button" onClick={() => toggle(l.id)} className="text-xs text-danger hover:underline">Quitar</button></td>
            </tr>))}</tbody>
        </table>
      </div>
      {shown.length === 0 && <p className="text-sm text-danger">Quitaste todos los renglones: dejá al menos uno para crear el remito.</p>}
      {gone.length > 0 && (
        <div className="rounded-xl border border-line p-3 text-sm">
          <p className="mb-1 text-xs text-muted">No viajan en este remito (siguen pendientes en la venta):</p>
          <ul className="space-y-1">{gone.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-2"><span className="min-w-0 truncate">{l.description}</span><button type="button" onClick={() => toggle(l.id)} className="text-xs text-brand-fg hover:underline">Volver a agregar</button></li>))}</ul>
        </div>
      )}
      {rows.some((r) => r.pending <= 0) && <p className="text-xs text-muted">Los productos ya remitidos por completo no aparecen.</p>}
    </section>
  );
}
