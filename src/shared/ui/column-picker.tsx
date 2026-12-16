"use client";

import { useEffect, useState } from "react";

export type PickerColumn = { key: string; label: string; hidden?: boolean };

/** Elegir que columnas ver en una tabla. Las celdas llevan data-col="clave"; aca solo se oculta con CSS.
 *  La eleccion se recuerda por tabla en este navegador. */
export function ColumnPicker({ tableId, columns }: { tableId: string; columns: PickerColumn[] }) {
  const defaults = columns.filter((c) => c.hidden).map((c) => c.key);
  const [hidden, setHidden] = useState<string[]>(defaults);
  const storeKey = `cols:${tableId}`;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storeKey);
      if (saved) setHidden((JSON.parse(saved) as string[]).filter((k) => columns.some((c) => c.key === k)));
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeKey]);

  function update(next: string[]) {
    setHidden(next);
    try { localStorage.setItem(storeKey, JSON.stringify(next)); } catch {}
  }
  const css = hidden.map((k) => `#${tableId} [data-col="${k}"]{display:none}`).join("");

  return (
    <details className="relative">
      <style>{css}</style>
      <summary className="btn-ghost cursor-pointer list-none py-2">Columnas ({columns.length - hidden.length}/{columns.length})</summary>
      <div className="glass absolute right-0 z-20 mt-2 max-h-80 w-64 space-y-0.5 overflow-y-auto rounded-2xl p-2">
        {columns.map((c) => (
          <label key={c.key} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm hover:bg-brand/[0.08]">
            <input type="checkbox" checked={!hidden.includes(c.key)} className="accent-[#00638e]"
              onChange={(e) => update(e.target.checked ? hidden.filter((k) => k !== c.key) : [...hidden, c.key])} />
            {c.label}
          </label>
        ))}
        <button type="button" onClick={() => update(defaults)} className="mt-1 w-full rounded-lg px-2.5 py-1.5 text-left text-sm text-brand-fg hover:bg-brand/[0.08]">
          Restablecer columnas
        </button>
      </div>
    </details>
  );
}
