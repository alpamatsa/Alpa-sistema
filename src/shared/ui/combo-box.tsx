"use client";

import { useEffect, useRef, useState } from "react";

/** Campo con busqueda: escribe, consulta al servidor y muestra opciones para elegir. */
export function ComboBox<T>({ endpoint, value, onText, onPick, render, placeholder, className = "" }: {
  endpoint: string; value: string; onText: (v: string) => void; onPick: (item: T) => void;
  render: (item: T) => React.ReactNode; placeholder?: string; className?: string;
}) {
  const [items, setItems] = useState<T[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (!open || value.trim().length < 2) { setItems([]); return; }
    const id = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`${endpoint}${endpoint.includes("?") ? "&" : "?"}q=${encodeURIComponent(value.trim())}`);
        if (res.ok && id === seq.current) setItems((await res.json()) as T[]);
      } catch { /* sin conexion: no se muestran sugerencias */ }
    }, 250);
    return () => clearTimeout(t);
  }, [value, open, endpoint]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div ref={box} className={`relative ${className}`}>
      <input value={value} placeholder={placeholder} autoComplete="off" className="field w-full"
        onChange={(e) => { onText(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} />
      {open && items.length > 0 && (
        <ul className="absolute left-0 right-0 z-30 mt-1 border border-line bg-raised shadow-xl max-h-72 overflow-y-auto rounded-xl p-1 text-sm" role="listbox">
          {items.map((it, i) => (
            <li key={i}>
              <button type="button" className="w-full rounded-lg px-3 py-2 text-left hover:bg-brand/10"
                onClick={() => { onPick(it); setOpen(false); setItems([]); }}>{render(it)}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
