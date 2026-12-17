"use client";

import { useMemo, useState } from "react";
import { calculate, type Material } from "@/modules/logistics/calc";

type M = Material & { category: string | null };
type Line = { key: number; materialId: string; qty: string; filter: string };
const n = (v: number | null, d = 1) => (v === null ? "—" : v.toLocaleString("es-AR", { maximumFractionDigits: d }));

export function CalculatorForm({ materials }: { materials: M[] }) {
  const [lines, setLines] = useState<Line[]>([{ key: 1, materialId: "", qty: "", filter: "" }]);
  const byId = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);
  const set = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const rows = lines.map((l) => {
    const m = byId.get(l.materialId) ?? null;
    const q = Number(l.qty.replace(",", "."));
    return { l, m, r: m && q > 0 ? calculate(m, q) : null };
  });
  const totalKg = rows.reduce((a, x) => a + (x.r?.weightKg ?? 0), 0);
  const totalM = rows.reduce((a, x) => a + (x.r?.meters ?? 0), 0);
  const maxLen = rows.reduce((a, x) => Math.max(a, x.r?.pieceLength ?? 0), 0);
  const incomplete = rows.some((x) => x.r && x.r.weightKg === null);
  return (
    <div className="space-y-4">
      {rows.map(({ l, m, r }) => {
        const f = l.filter.trim().toLowerCase();
        const opts = materials.filter((x) => !f || x.name.toLowerCase().includes(f) || (x.category ?? "").toLowerCase().includes(f)).slice(0, 200);
        return (
          <div key={l.key} className="glass space-y-3 rounded-2xl p-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="space-y-1.5 text-sm font-medium">Buscar<input value={l.filter} onChange={(e) => set(l.key, { filter: e.target.value })} placeholder="Nombre o categoría" className="field w-56 font-normal" /></label>
              <label className="min-w-64 flex-1 space-y-1.5 text-sm font-medium">Material
                <select value={l.materialId} onChange={(e) => set(l.key, { materialId: e.target.value })} className="field w-full font-normal">
                  <option value="">Elegí un material</option>
                  {m && !opts.includes(m) && <option value={m.id}>{m.name}</option>}
                  {opts.map((x) => <option key={x.id} value={x.id}>{x.category ? `${x.category} · ` : ""}{x.name}</option>)}
                </select>
              </label>
              <label className="space-y-1.5 text-sm font-medium">Cantidad{m?.contagram_unit ? ` (${m.contagram_unit})` : ""}
                <input value={l.qty} onChange={(e) => set(l.key, { qty: e.target.value })} inputMode="decimal" className="field w-32 font-normal" /></label>
              {lines.length > 1 && <button type="button" className="text-sm text-danger underline" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>Quitar</button>}
            </div>
            {r && (
              <div className="text-sm">
                <p><b>{n(r.pieceQty, 0)}</b> {r.logisticUnit ?? ""} · largo {n(r.pieceLength, 2)} m · total {n(r.meters, 2)} m · <b>{n(r.weightKg)} kg</b></p>
                {r.warnings.map((w) => <p key={w} className="text-muted">⚠ {w}</p>)}
              </div>
            )}
          </div>
        );
      })}
      <button type="button" className="chip text-sm" onClick={() => setLines((ls) => [...ls, { key: Math.max(...ls.map((x) => x.key)) + 1, materialId: "", qty: "", filter: "" }])}>+ Agregar material</button>
      <div className="glass rounded-2xl p-4 text-sm">
        <div className="text-xs text-muted">Total</div>
        <p className="mt-1 text-xl font-semibold">{n(totalKg)} kg · {n(totalM, 2)} m</p>
        <p className="mt-1 text-muted">Pieza más larga: {maxLen ? `${n(maxLen, 2)} m` : "—"}{incomplete ? " · el peso está incompleto: a algún material le faltan datos." : ""}</p>
      </div>
    </div>
  );
}
