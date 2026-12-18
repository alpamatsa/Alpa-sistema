"use client";

import { useMemo, useState } from "react";

export type PickWorker = { id: string; name: string; dni: string; team: string | null };
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Buscador de personas: se escribe nombre, apellido o DNI, se elige de los resultados y queda como etiqueta. */
export function WorkerPicker({ workers, initial = [], name = "worker" }: { workers: PickWorker[]; initial?: string[]; name?: string }) {
  const [sel, setSel] = useState<string[]>(initial);
  const [q, setQ] = useState("");
  const byId = useMemo(() => new Map(workers.map((w) => [w.id, w])), [workers]);
  const hits = useMemo(() => {
    const t = norm(q).trim();
    if (!t) return [];
    return workers.filter((w) => !sel.includes(w.id) && (norm(w.name).includes(t) || w.dni.includes(t.replace(/\D/g, "") || "§"))).slice(0, 8);
  }, [q, sel, workers]);
  return (
    <div className="space-y-2 sm:col-span-2">
      <div className="relative">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, apellido o DNI…" aria-label="Buscar persona" className="field w-full" autoComplete="off" />
        {hits.length > 0 && (
          <ul className="glass absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-line shadow-lg">
            {hits.map((w) => (
              <li key={w.id}><button type="button" onClick={() => { setSel((s) => [...s, w.id]); setQ(""); }} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-brand/10">
                <span>{w.name}</span><span className="text-xs text-muted">{w.team ?? "Sin equipo"} · DNI {w.dni}</span></button></li>))}
          </ul>
        )}
        {q.trim() && hits.length === 0 && <p className="mt-1 text-xs text-muted">No hay coincidencias (o ya está elegida).</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {sel.map((id) => (
          <span key={id} className="chip gap-1.5">
            {byId.get(id)?.name ?? id}
            <button type="button" onClick={() => setSel((s) => s.filter((x) => x !== id))} aria-label="Quitar" className="text-muted hover:text-danger">×</button>
            <input type="hidden" name={name} value={id} />
          </span>))}
        {sel.length === 0 && <span className="text-xs text-muted">Todavía no elegiste a nadie.</span>}
      </div>
      {sel.length > 0 && <p className="text-xs text-muted">{sel.length} persona(s) elegida(s).</p>}
    </div>
  );
}
