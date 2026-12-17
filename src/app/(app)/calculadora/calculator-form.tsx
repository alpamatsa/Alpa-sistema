"use client";

import { useMemo, useState } from "react";

export type CalcMaterial = {
  id: string; categoria: string | null; material: string; alias_contagram: string | null; presentacion: string | null;
  unidad_contagram: string | null; pieza: string | null; largo_m: number | null; ancho_m: number | null;
  piezas_por_m2: number | null; piezas_por_caja: number | null; m2_por_caja: number | null;
  peso_kg: number | null; peso_base: string | null; dato_original: string | null; observaciones: string | null; estado: string;
};
type Unit = "m2" | "pieza" | "ml" | "caja";

const UNITS: Unit[] = ["m2", "pieza", "ml", "caja"];
const HINT: Record<Unit, string> = { ml: "largo_m", caja: "m2_por_caja o piezas_por_caja", m2: "piezas_por_m2 o m2_por_caja", pieza: "piezas_por_m2, piezas_por_caja o largo_m" };
const norm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const fmt = (n: number) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: 2 });
const up = (n: number) => Math.ceil(Math.round(n * 1e6) / 1e6);
const pl = (p: string) => (p.endsWith("d") ? p + "es" : p + "s");
const isInt = (u: string) => u === "pieza" || u === "caja";
const lab = (u: string, m: CalcMaterial, n = 2) =>
  ({ m2: "m²", ml: "m lineales", caja: n === 1 ? "caja" : "cajas", pieza: n === 1 ? m.pieza || "unidad" : pl(m.pieza || "unidad") } as Record<string, string>)[u];
const estadoClass = (e: string) => (e === "OK" ? "text-emerald-600 dark:text-emerald-400" : e === "INCOMPLETO" ? "text-danger" : "text-amber-600 dark:text-amber-400");

// Motor: grafo de equivalencias con los factores cargados (null = faltan datos)
function edges(m: CalcMaterial): [string, string, number][] {
  const e: [string, string, number][] = [];
  if (m.piezas_por_m2) e.push(["m2", "pieza", m.piezas_por_m2]);
  else if (m.piezas_por_caja && m.m2_por_caja) e.push(["m2", "pieza", m.piezas_por_caja / m.m2_por_caja]);
  if (m.largo_m) e.push(["pieza", "ml", m.largo_m]);
  if (m.piezas_por_caja) e.push(["caja", "pieza", m.piezas_por_caja]);
  if (m.m2_por_caja) e.push(["caja", "m2", m.m2_por_caja]);
  return e;
}
function conv(m: CalcMaterial, q: number, a: string, b: string): number | null {
  if (a === b) return q;
  const E = edges(m), seen: Record<string, number> = { [a]: q }, Q = [a];
  while (Q.length) {
    const u = Q.shift()!;
    for (const [x, y, f] of E) {
      if (x === u && !(y in seen)) { seen[y] = seen[u] * f; Q.push(y); }
      else if (y === u && !(x in seen)) { seen[x] = seen[u] / f; Q.push(x); }
    }
  }
  return b in seen ? seen[b] : null;
}

export function CalculatorForm({ materials }: { materials: CalcMaterial[] }) {
  const [q, setQ] = useState("");
  const [cur, setCur] = useState<CalcMaterial | null>(null);
  const [qty, setQty] = useState("");
  const [from, setFrom] = useState<string>("m2");
  const [to, setTo] = useState<string>("pieza");

  const list = useMemo(() => {
    const t = norm(q).split(/\s+/).filter(Boolean);
    return materials.filter((m) => { const s = norm([m.material, m.alias_contagram, m.categoria, m.presentacion].join(" ")); return t.every((w) => s.includes(w)); });
  }, [materials, q]);

  function pick(m: CalcMaterial) {
    const base = m.unidad_contagram || "pieza";
    const reach = (u: string) => conv(m, 1, base, u) !== null;
    setCur(m); setFrom(base);
    setTo(["pieza", "caja", "m2", "ml"].find((u) => u !== base && reach(u)) || base);
  }

  const cardCls = "glass rounded-2xl p-5";
  const h2 = "mb-1.5 mt-3.5 text-xs font-medium uppercase tracking-wider text-muted first:mt-0";
  const msgCls = (w: boolean) => `mt-3 rounded-xl border px-3.5 py-2.5 text-sm ${w ? "border-amber-400/50 bg-amber-400/10 text-amber-800 dark:text-amber-200" : "border-danger/40 bg-danger/10 text-danger"}`;

  let result: React.ReactNode;
  const qn = parseFloat(String(qty).replace(",", "."));
  if (!cur) result = <div className="text-muted">Elegí un material e ingresá una cantidad.</div>;
  else if (!(qn > 0)) result = <div className="text-muted">Ingresá una cantidad para calcular.</div>;
  else {
    const m = cur, a = from, b = to;
    const x = conv(m, qn, a, b);
    if (x === null) {
      result = (<><h2 className={h2}>Resultado</h2><div className={msgCls(false)}>Faltan datos para convertir <b>{lab(a, m)}</b> → <b>{lab(b, m)}</b> en este material.<br />Completá en Logística → Materiales: <b>{HINT[b as Unit]}</b>.</div></>);
    } else {
      const buy = isInt(b) ? up(x) : x;
      const cubre = b === "caja" && m.m2_por_caja ? (() => { const mm = conv(m, qn, a, "m2"); return mm === null ? null : { cub: buy * m.m2_por_caja!, sob: buy * m.m2_por_caja! - mm }; })() : null;
      let w: [number, string] | null = null;
      if (m.peso_kg && m.peso_base) {
        let wq = conv(m, buy, b, m.peso_base);
        if (wq !== null) { if (isInt(m.peso_base)) wq = up(wq); w = [wq * m.peso_kg, `${fmt(wq)} ${lab(m.peso_base, m, wq)} × ${fmt(m.peso_kg)} kg`]; }
      }
      const eq = UNITS.filter((u) => u !== b).map((u) => { const v = conv(m, qn, a, u); return v === null ? null : `${fmt(isInt(u) ? up(v) : v)} ${lab(u, m, isInt(u) ? up(v) : v)}`; }).filter(Boolean) as string[];
      result = (
        <>
          <h2 className={h2}>Resultado</h2>
          <div className="animate-pop bg-gradient-to-r from-fg to-brand-fg bg-clip-text text-4xl font-bold leading-tight text-transparent">{fmt(buy)} {lab(b, m, buy)}</div>
          {isInt(b) && Math.abs(x - buy) > 1e-6 && <div className="mt-0.5 text-sm text-muted">Cantidad exacta: {fmt(x)} · se redondea hacia arriba</div>}
          {cubre && <div className="mt-0.5 text-sm text-muted">Cubren {fmt(cubre.cub)} m²{cubre.sob > 0.005 ? ` (sobran ${fmt(cubre.sob)} m²)` : ""}</div>}
          <h2 className={h2}>Peso total</h2>
          {w ? <><div className="animate-pop text-2xl font-semibold text-brand-fg">{fmt(w[0])} kg</div><div className="mt-0.5 text-sm text-muted">{w[1]}</div></> : <div className={msgCls(false)}>Sin datos de peso para esta conversión.</div>}
          {eq.length > 0 && <><h2 className={h2}>Equivalencias</h2><div className="flex flex-wrap gap-2">{eq.map((e) => <span key={e} className="rounded-full border border-brand/25 bg-brand/10 px-3 py-1 text-sm">{e}</span>)}</div></>}
          {m.estado !== "OK" && <div className={msgCls(true)}>⚠ Material con datos {m.estado === "VALIDAR" ? "pendientes de validar" : "incompletos"}. Revisá la ficha.</div>}
        </>
      );
    }
  }

  const row = (k: string, v: React.ReactNode) => (v ? <><dt className="text-muted">{k}</dt><dd>{v}</dd></> : null);
  const m = cur;
  const dim = m?.largo_m ? `${fmt(m.largo_m)} m${m.ancho_m ? " × " + fmt(m.ancho_m * 100) + " cm" : ""}` : null;
  const swap = () => { setFrom(to); setTo(from); };
  const unitOpts = (
    <>{UNITS.map((u) => <option key={u} value={u}>{cur ? lab(u, cur) : u}{cur && conv(cur, 1, cur.unidad_contagram || "pieza", u) === null ? " · sin datos" : ""}</option>)}</>
  );

  return (
    <div className="grid items-start gap-4 md:grid-cols-2">
      <section className={cardCls}>
        <h2 className={h2}>Material</h2>
        <input value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" placeholder="Buscar: deck, PGC, piso, Contagram…" className="field w-full"
          onKeyDown={(e) => { if (e.key === "Enter" && list[0]) pick(list[0]); }} />
        <div className="mt-2 grid max-h-[230px] gap-1.5 overflow-auto">
          {list.length ? list.map((x) => (
            <button key={x.id} type="button" onClick={() => pick(x)}
              className={`rounded-xl border px-3 py-2.5 text-left transition hover:translate-x-0.5 hover:border-brand-fg hover:bg-brand/10 ${cur?.id === x.id ? "border-brand-fg bg-brand/10" : "border-transparent bg-brand/[0.04]"}`}>
              {x.material}{x.alias_contagram ? ` · ${x.alias_contagram}` : ""}
              <small className="block text-muted">{x.presentacion || ""} · <span className={estadoClass(x.estado)}>●</span> {x.estado}</small>
            </button>)) : <div className="text-muted">Sin resultados.</div>}
        </div>
        <h2 className={h2}>Cantidad</h2>
        <input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" placeholder="Ej: 50" className="field w-full" />
        <h2 className={h2}>Convertir</h2>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
          <select value={from} onChange={(e) => setFrom(e.target.value)} className="field w-full">{unitOpts}</select>
          <button type="button" onClick={swap} title="Invertir" className="h-[42px] w-[42px] rounded-full border border-brand/30 bg-brand/10 text-lg text-brand-fg transition-transform duration-300 hover:rotate-180 hover:bg-brand/20">⇄</button>
          <select value={to} onChange={(e) => setTo(e.target.value)} className="field w-full">{unitOpts}</select>
        </div>
      </section>
      <section className={cardCls}>{result}</section>
      {m && (
        <section className={`${cardCls} md:col-span-2`}>
          <h2 className={h2}>Ficha del material <span className={`ml-1 inline-block rounded-full border border-current px-2.5 py-0.5 text-[0.72rem] font-bold normal-case tracking-normal ${estadoClass(m.estado)}`}>{m.estado}</span></h2>
          <div className="mb-2.5 text-xl font-semibold">{m.material}</div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            {row("Categoría", m.categoria)}{row("Presentación", m.presentacion)}{row("Dimensiones", dim)}
            {row("Se vende en Contagram por", lab(m.unidad_contagram || "pieza", m))}
            {row("Tablas/piezas por m²", m.piezas_por_m2 && fmt(m.piezas_por_m2))}
            {row("Piezas por caja", m.piezas_por_caja)}{row("m² por caja", m.m2_por_caja && fmt(m.m2_por_caja))}
            {row("Peso", m.peso_kg ? `${fmt(m.peso_kg)} kg por ${m.peso_base === "caja" ? "caja" : m.peso_base === "pieza" ? lab("pieza", m, 1) : m.peso_base === "ml" ? "metro lineal" : "m²"}` : <span className="text-danger">Sin dato</span>)}
            {row("Dato original (Excel)", <span className="text-muted">{m.dato_original || ""}</span>)}
          </dl>
          {m.observaciones && <div className={msgCls(true)}>{m.estado !== "OK" ? "⚠ A validar: " : "ℹ "}{m.observaciones}</div>}
        </section>
      )}
    </div>
  );
}
