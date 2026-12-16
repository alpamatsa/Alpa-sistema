"use client";

import { useSearchParams } from "next/navigation";

/** "Exportar a Excel": lleva los filtros que se están viendo y permite sumar un rango de fechas. */
export function ExportPanel({ list, dateLabel }: { list: string; dateLabel: string }) {
  const sp = useSearchParams();
  const kept = [...sp.entries()].filter(([k, v]) => v && k !== "page" && k !== "xd" && k !== "xh");
  return (
    <details className="relative">
      <summary className="btn-ghost cursor-pointer list-none py-2">Exportar a Excel</summary>
      <form method="get" action={`/api/exportar/${list}`} className="glass absolute right-0 z-20 mt-2 w-72 space-y-3 rounded-2xl p-4">
        {kept.map(([k, v]) => <input key={k + v} type="hidden" name={k} value={v} />)}
        <p className="text-xs text-muted">Se exporta la lista completa con los filtros activos. {dateLabel}:</p>
        <label className="block space-y-1 text-xs font-medium">Desde<input type="date" name="xd" className="field w-full text-sm font-normal" /></label>
        <label className="block space-y-1 text-xs font-medium">Hasta<input type="date" name="xh" className="field w-full text-sm font-normal" /></label>
        <button type="submit" className="btn-primary w-full">Descargar Excel</button>
      </form>
    </details>
  );
}
