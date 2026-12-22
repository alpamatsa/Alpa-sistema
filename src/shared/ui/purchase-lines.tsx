"use client";

import { useMemo, useState, type ReactNode } from "react";
import { VAT_RATES, lineNet, money, quoteTotals } from "@/modules/quotes/calc";
import { ComboBox } from "@/shared/ui/combo-box";

export type ColorOpt = { variant_id: string; code: string; name: string; color: string | null; sale_price: number | null };
type Product = { colors?: ColorOpt[]; variant_id: string; code: string; name: string; status: string; vat_purchase_rate?: number | null; vat_sale_rate: number | null; sale_price?: number | null };
export type PLine = { colors?: ColorOpt[]; key: number; variantId: string | null; code: string; description: string; quantity: string; unitCost: string; discountPct: string; vatRate: number };
export const blankLine = (key: number): PLine => ({ key, variantId: null, code: "", description: "", quantity: "1", unitCost: "", discountPct: "0", vatRate: 21 });
const num = (s: string) => { const t = s.trim(); const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t); return Number.isFinite(n) ? n : 0; };

export const linesPayload = (ls: PLine[]) => ls.filter((l) => l.description.trim()).map((l) => ({
  variant_id: l.variantId, description: l.description, quantity: num(l.quantity), unit_cost: num(l.unitCost), unit_price: num(l.unitCost), discount_pct: num(l.discountPct), vat_rate: l.vatRate,
}));

/** Renglones de producto de una compra: se eligen de la lista de productos o se escribe una descripcion libre. */
export function PurchaseLines({ lines, onChange, noVat, sale, lineDiscount, hideTotals, children }: { lines: PLine[]; onChange: (l: PLine[]) => void; noVat?: boolean; sale?: boolean; lineDiscount?: boolean; hideTotals?: boolean; children?: ReactNode }) {
  const [next, setNext] = useState(() => Math.max(0, ...lines.map((l) => l.key)) + 1);
  const upd = (key: number, patch: Partial<PLine>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const disc = !!(sale || lineDiscount);
  const parsed = useMemo(() => lines.map((l) => ({ quantity: num(l.quantity), unitPrice: num(l.unitCost), discountPct: disc ? num(l.discountPct) : 0, vatRate: noVat ? 0 : l.vatRate })), [lines, noVat, disc]);
  const totals = useMemo(() => quoteTotals(parsed), [parsed]);
  const lbl = "block space-y-1.5 text-sm font-medium";

  return (
    <div className="space-y-3 sm:col-span-2">
      {lines.map((l, i) => (
        <div key={l.key} className={`grid items-end gap-2 rounded-xl border border-line p-3 ${disc ? "lg:grid-cols-[minmax(0,1fr)_5.5rem_8rem_5rem_5.5rem_8rem_2.5rem]" : "lg:grid-cols-[minmax(0,1fr)_5.5rem_8rem_5.5rem_8rem_2.5rem]"}`}>
          <label className={lbl}>{i === 0 ? "Producto o descripción" : <span className="sr-only">Producto o descripción</span>}
            <ComboBox<Product> endpoint="/api/buscar/productos" value={l.description} placeholder="Buscar producto o escribir una descripción…"
              onText={(v) => onChange(lines.map((x) => (x.key === l.key ? { ...x, description: v, variantId: null, code: "", colors: undefined } : x)))}
              onPick={(p) => upd(l.key, { colors: p.colors, variantId: p.variant_id, code: p.code, description: p.name, ...(sale && p.sale_price != null ? { unitCost: String(p.sale_price).replace(".", ",") } : {}),
                vatRate: (VAT_RATES as readonly number[]).includes(Number(sale ? p.vat_sale_rate : (p.vat_purchase_rate ?? p.vat_sale_rate))) ? Number(sale ? p.vat_sale_rate : (p.vat_purchase_rate ?? p.vat_sale_rate)) : l.vatRate })}
              render={(p) => <><span className="font-mono text-xs text-muted">{p.code}</span> <span className="font-medium">{p.name}</span>{p.colors && <span className="chip ml-2">{p.colors.length} colores</span>}{p.status === "review" && <span className="chip ml-2">por revisar</span>}</>} />
            {l.code && <span className="font-mono text-xs font-normal text-muted">{l.code}</span>}
            {l.colors && (
              <select aria-label="Color" value={l.variantId ?? ""} className="field mt-1 w-full font-normal"
                onChange={(e) => { const c = l.colors!.find((x) => x.variant_id === e.target.value); if (c) upd(l.key, { variantId: c.variant_id, code: c.code, description: c.name, ...(sale && c.sale_price != null ? { unitCost: String(c.sale_price).replace(".", ",") } : {}) }); }}>
                {l.colors.map((c) => <option key={c.variant_id} value={c.variant_id}>{c.color ?? "Estándar"} · {c.code}</option>)}
              </select>)}
          </label>
          <label className={lbl}>{i === 0 ? "Cantidad" : <span className="sr-only">Cantidad</span>}<input inputMode="decimal" value={l.quantity} onChange={(e) => upd(l.key, { quantity: e.target.value })} className="field w-full text-right font-normal" /></label>
          <label className={lbl}>{i === 0 ? (sale ? "Precio unitario" : "Costo unitario") : <span className="sr-only">Precio o costo unitario</span>}<input inputMode="decimal" value={l.unitCost} placeholder="0,00" onChange={(e) => upd(l.key, { unitCost: e.target.value })} className="field w-full text-right font-normal" /></label>
          {disc && <label className={lbl}>{i === 0 ? (sale ? "% Bonif." : "% Desc.") : <span className="sr-only">Bonificación</span>}<input inputMode="decimal" value={l.discountPct} onChange={(e) => upd(l.key, { discountPct: e.target.value })} className="field w-full text-right font-normal" /></label>}
          <label className={lbl}>{i === 0 ? "IVA" : <span className="sr-only">IVA</span>}
            <select disabled={noVat} value={noVat ? 0 : l.vatRate} onChange={(e) => upd(l.key, { vatRate: Number(e.target.value) })} className="field w-full font-normal">
              {VAT_RATES.map((v) => <option key={v} value={v}>{String(v).replace(".", ",")}%</option>)}</select></label>
          <div className="pb-2.5 text-right text-sm"><span className="text-xs text-muted">Subtotal</span><div className="font-medium">$ {money(lineNet(parsed[i]))}</div></div>
          <button type="button" aria-label="Quitar renglón" title="Quitar renglón" disabled={lines.length === 1} onClick={() => onChange(lines.filter((x) => x.key !== l.key))} className="btn-ghost px-0 py-2 disabled:opacity-40">✕</button>
        </div>
      ))}
      <button type="button" className="btn-ghost" onClick={() => { onChange([...lines, blankLine(next)]); setNext(next + 1); }}>Agregar producto</button>
      {children}
      {!hideTotals && (
        <dl className="ml-auto max-w-sm space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-muted">Neto</dt><dd>$ {money(totals.net)}</dd></div>
          {totals.byVat.filter(([r]) => r > 0).map(([r, v]) => <div key={r} className="flex justify-between"><dt className="text-muted">IVA {String(r).replace(".", ",")}%</dt><dd>$ {money(v.vat)}</dd></div>)}
          <div className="flex justify-between border-t border-line pt-2 text-base font-semibold"><dt>Total de los renglones</dt><dd>$ {money(totals.total)}</dd></div>
        </dl>
      )}
    </div>
  );
}

/** Version para formularios de edicion: guarda los renglones en un campo oculto (JSON). */
export function PurchaseLinesField({ initial, name = "lines" }: { initial: PLine[]; name?: string }) {
  const [lines, setLines] = useState<PLine[]>(initial.length ? initial : [blankLine(1)]);
  return (<><input type="hidden" name={name} value={JSON.stringify(linesPayload(lines))} /><PurchaseLines lines={lines} onChange={setLines} lineDiscount /></>);
}
