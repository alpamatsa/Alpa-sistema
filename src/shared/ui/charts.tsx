/** Gráficos simples en SVG (sin librerías): se dibujan en el servidor y se adaptan al ancho. */
export const SERIES_COLORS = { sales: "#0E86C0", purchases: "#7CC8E8", expenses: "#5B6CF0", result: "#14A38B" } as const;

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

export type BarSeries = { label: string; color: string; values: number[]; /** Series con el mismo grupo se dibujan apiladas en una sola columna. */ group?: string };

/** Barras por período (por ejemplo, meses). Las series con el mismo `group` se apilan en una sola columna. */
export function GroupedBars({ labels, series, caption, width = 760, format = money, showValues = false }: { labels: string[]; series: BarSeries[]; caption: string; width?: number; format?: (n: number) => string; showValues?: boolean }) {
  const W = width, H = 280, L = 56, R = 8, T = 10, B = 28;
  // Una columna por grupo (o por serie si no tiene grupo), en el orden en que aparecen.
  const cols: BarSeries[][] = [];
  const idx = new Map<string, number>();
  for (const s of series) {
    const key = s.group ?? `__${s.label}`;
    if (!idx.has(key)) { idx.set(key, cols.length); cols.push([]); }
    cols[idx.get(key)!].push(s);
  }
  const posTotal = (c: BarSeries[], i: number) => c.reduce((a, s) => a + Math.max(s.values[i] ?? 0, 0), 0);
  const negTotal = (c: BarSeries[], i: number) => c.reduce((a, s) => a + Math.min(s.values[i] ?? 0, 0), 0);
  const idxs = labels.map((_, i) => i);
  const max = niceMax(Math.max(0, ...cols.flatMap((c) => idxs.map((i) => posTotal(c, i)))));
  const min = Math.min(0, ...cols.flatMap((c) => idxs.map((i) => negTotal(c, i))));
  const lo = min < 0 ? -niceMax(-min) : 0;
  const y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (max - lo));
  const gw = (W - L - R) / labels.length, bw = Math.min(cols.length === 1 ? 30 : 18, (gw * 0.8) / cols.length);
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
        const x0 = L + gw * i + (gw - bw * cols.length) / 2;
        return (
          <g key={lab}>
            {cols.map((c, j) => {
              let up = 0, down = 0;
              return c.map((s) => {
                const v = s.values[i] ?? 0;
                const from = v >= 0 ? up : down, to = from + v;
                if (v >= 0) up = to; else down = to;
                const top = y(Math.max(from, to)), h = Math.abs(y(from) - y(to));
                return (
                  <g key={`${j}-${s.label}`}>
                    <rect className="chart-bar" style={{ animationDelay: `${Math.min(i * 40, 900) + j * 60}ms` }} x={x0 + bw * j} y={top} width={bw - 1.5} height={Math.max(h, v ? 1 : 0)} rx={c.length > 1 ? 1 : 2} fill={s.color}><title>{`${lab} · ${s.label}: ${format(v)}`}</title></rect>
                    {showValues && c.length === 1 && v > 0 && <text x={x0 + bw * j + (bw - 1.5) / 2} y={top - 4} textAnchor="middle" className="fill-fg chart-fade" style={{ animationDelay: `${Math.min(i * 40, 900) + 450}ms` }} fontSize={10} fontWeight={600}>{format(v)}</text>}
                  </g>
                );
              });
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
      {rows.map((r, idx) => (
        <li key={r.name} className="text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate" title={r.name}>{r.name}</span>
            <span className="shrink-0 tabular-nums text-muted">{money(r.value)}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-line/60"><div className="bar-glow chart-hbar h-2 rounded-full" style={{ width: `${Math.max(1.5, (r.value / max) * 100)}%`, background: color, animationDelay: `${idx * 70}ms` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export const PALETTE = ["#0E86C0", "#7CC8E8", "#14A38B", "#5B6CF0", "#2B4A6F", "#A8B4C4"];
const OTHER = "#CBD3DE";

/** Líneas por período (por ejemplo, acumulados). */
export function LineChart({ labels, series, caption, width = 760, area = false, format = money }: { labels: string[]; series: BarSeries[]; caption: string; width?: number; area?: boolean; format?: (n: number) => string }) {
  const W = width, H = 260, L = 56, R = 12, T = 10, B = 28;
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  const y = (v: number) => T + (H - T - B) * (1 - v / max);
  const x = (i: number) => L + ((W - L - R) * (labels.length <= 1 ? 0.5 : i / (labels.length - 1)));
  const step = Math.max(1, Math.ceil(labels.length / 12));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={caption} className="h-auto w-full">
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <line x1={L} x2={W - R} y1={y((max * i) / 4)} y2={y((max * i) / 4)} className="stroke-line" strokeWidth={1} />
          <text x={L - 6} y={y((max * i) / 4) + 4} textAnchor="end" className="fill-muted" fontSize={10}>{compact((max * i) / 4)}</text>
        </g>
      ))}
      {labels.map((lab, i) => i % step === 0 && <text key={lab + i} x={x(i)} y={H - 8} textAnchor="middle" className="fill-muted" fontSize={10}>{lab}</text>)}
      {series.map((s) => (
        <g key={s.label}>
          {area && s.values.length > 1 && <polygon className="chart-fade" style={{ animationDelay: "700ms" }} fill={s.color} fillOpacity={0.22} points={`${x(0)},${y(0)} ${s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} ${x(s.values.length - 1)},${y(0)}`} />}
          <polyline className="chart-line" pathLength={1} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")} />
          {labels.length <= 24 && s.values.map((v, i) => <circle key={i} className="chart-dot" style={{ animationDelay: `${300 + (i / Math.max(1, labels.length - 1)) * 900}ms` }} cx={x(i)} cy={y(v)} r={3} fill={s.color}><title>{`${labels[i]} · ${s.label}: ${format(v)}`}</title></circle>)}
        </g>
      ))}
    </svg>
  );
}

/** Anillo (hole > 0) o torta (hole = 0) con leyenda. Agrupa lo que sobra en "Otros". */
export function Donut({ rows, hole = 0.62, centerLabel, caption, max = 6, format = money }: { rows: { name: string; value: number }[]; hole?: number; centerLabel?: string; caption: string; max?: number; format?: (n: number) => string }) {
  const sorted = rows.filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
  const head = sorted.slice(0, max), rest = sorted.slice(max).reduce((p, r) => p + r.value, 0);
  const parts = [...head.map((r, i) => ({ ...r, color: PALETTE[i % PALETTE.length] })), ...(rest > 0 ? [{ name: "Otros", value: rest, color: OTHER }] : [])];
  const total = parts.reduce((p, r) => p + r.value, 0);
  if (total <= 0) return <p className="text-sm text-muted">No hay datos en este período.</p>;
  const R = 80, C = 100;
  let acc = 0;
  const arcs = parts.map((p) => {
    const a0 = (acc / total) * 2 * Math.PI - Math.PI / 2; acc += p.value;
    const a1 = (acc / total) * 2 * Math.PI - Math.PI / 2;
    const pt = (a: number, r: number) => `${C + r * Math.cos(a)},${C + r * Math.sin(a)}`;
    const large = a1 - a0 > Math.PI ? 1 : 0, r0 = R * hole;
    const full = parts.length === 1;
    const d = full ? `M ${C},${C - R} A ${R},${R} 0 1 1 ${C - 0.01},${C - R} Z`
      : `M ${pt(a0, R)} A ${R},${R} 0 ${large} 1 ${pt(a1, R)} ${hole > 0 ? `L ${pt(a1, r0)} A ${r0},${r0} 0 ${large} 0 ${pt(a0, r0)}` : `L ${C},${C}`} Z`;
    return { ...p, d };
  });
  return (
    <div className="flex flex-wrap items-center gap-5">
      <svg viewBox="0 0 200 200" role="img" aria-label={caption} className="h-44 w-44 shrink-0">
        {arcs.map((a, i) => <path key={a.name} className="chart-slice" style={{ animationDelay: `${i * 90}ms` }} d={a.d} fill={a.color} stroke="rgba(255,255,255,0.55)" strokeWidth={1}><title>{`${a.name}: ${format(a.value)} (${((a.value / total) * 100).toFixed(1)} %)`}</title></path>)}
        {hole > 0 && centerLabel && <text x={C} y={C + 5} textAnchor="middle" className="fill-fg chart-fade" style={{ animationDelay: "500ms" }} fontSize={15} fontWeight={600}>{centerLabel}</text>}
      </svg>
      <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
        {parts.map((p) => (
          <li key={p.name} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: p.color }} />
            <span className="min-w-0 flex-1 truncate" title={p.name}>{p.name}</span>
            <span className="shrink-0 tabular-nums text-muted">{((p.value / total) * 100).toFixed(1)} %</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
