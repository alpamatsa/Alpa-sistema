/** Gráficos simples en SVG (sin librerías): se dibujan en el servidor y se adaptan al ancho. */
export const SERIES_COLORS = { sales: "#1B8DBF", purchases: "#E0A030", expenses: "#8A94A6", result: "#2E9E6B" } as const;

export const money = (n: number) => `$ ${n.toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;
export function compact(n: number) {
  const a = Math.abs(n), s = n < 0 ? "-" : "";
  if (a >= 1e9) return `${s}${(a / 1e9).toLocaleString("es-AR", { maximumFractionDigits: 1 })} mil M`;
  if (a >= 1e6) return `${s}${(a / 1e6).toLocaleString("es-AR", { maximumFractionDigits: a >= 1e8 ? 0 : 1 })} M`;
  if (a >= 1e3) return `${s}${Math.round(a / 1e3).toLocaleString("es-AR")} mil`;
  return `${s}${Math.round(a)}`;
}
function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v)), f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((i) => <li key={i.label} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />{i.label}</li>)}
    </ul>
  );
}

export type BarSeries = { label: string; color: string; values: number[] };

/** Barras agrupadas por período (por ejemplo, meses). */
export function GroupedBars({ labels, series, caption }: { labels: string[]; series: BarSeries[]; caption: string }) {
  const W = 760, H = 280, L = 56, R = 8, T = 10, B = 28;
  const all = series.flatMap((s) => s.values);
  const max = niceMax(Math.max(0, ...all)), min = Math.min(0, ...all);
  const lo = min < 0 ? -niceMax(-min) : 0;
  const y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (max - lo));
  const gw = (W - L - R) / labels.length, bw = Math.min(14, (gw * 0.8) / series.length);
  const ticks = [0, 1, 2, 3, 4].map((i) => lo + ((max - lo) * i) / 4);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={caption} className="h-auto w-full">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="stroke-line" strokeWidth={1} />
          <text x={L - 6} y={y(t) + 4} textAnchor="end" className="fill-muted" fontSize={10}>{compact(t)}</text>
        </g>
      ))}
      {labels.map((lab, i) => {
        const x0 = L + gw * i + (gw - bw * series.length) / 2;
        return (
          <g key={lab}>
            {series.map((s, j) => {
              const v = s.values[i] ?? 0, top = y(Math.max(v, 0)), h = Math.abs(y(v) - y(0));
              return <rect key={s.label} x={x0 + bw * j} y={top} width={bw - 1.5} height={Math.max(h, v ? 1 : 0)} rx={2} fill={s.color}><title>{`${lab} · ${s.label}: ${money(v)}`}</title></rect>;
            })}
            <text x={L + gw * i + gw / 2} y={H - 8} textAnchor="middle" className="fill-muted" fontSize={10}>{lab}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** Ranking horizontal: una barra por nombre. */
export function HBars({ rows, color, caption }: { rows: { name: string; value: number }[]; color: string; caption: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2.5" aria-label={caption}>
      {rows.map((r) => (
        <li key={r.name} className="text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate" title={r.name}>{r.name}</span>
            <span className="shrink-0 tabular-nums text-muted">{money(r.value)}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-line/60"><div className="h-2 rounded-full" style={{ width: `${Math.max(1.5, (r.value / max) * 100)}%`, background: color }} /></div>
        </li>
      ))}
    </ul>
  );
}
