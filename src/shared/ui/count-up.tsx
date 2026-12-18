"use client";

import { useEffect, useState } from "react";

/** Muestra un valor ya formateado (es-AR) y lo hace "contar" desde cero al aparecer. Conserva prefijo, sufijo y decimales. */
export function CountUp({ value, duration = 1100 }: { value: string; duration?: number }) {
  const [text, setText] = useState(value);
  useEffect(() => {
    const m = value.match(/^(\D*?)(\d[\d.]*(?:,\d+)?)(.*)$/);
    if (!m || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setText(value); return; }
    const [, pre, numTxt, post] = m;
    const dec = numTxt.includes(",") ? numTxt.split(",")[1].length : 0;
    const target = Number(numTxt.replace(/\./g, "").replace(",", "."));
    if (!Number.isFinite(target)) return;
    let raf = 0;
    const t0 = performance.now();
    const fmt = (n: number) => n.toLocaleString("es-AR", { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const e = 1 - Math.pow(1 - p, 3);
      setText(p >= 1 ? value : `${pre}${fmt(target * e)}${post}`);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{text}</>;
}
