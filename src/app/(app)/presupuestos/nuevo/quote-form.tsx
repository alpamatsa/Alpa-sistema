"use client";

import { useActionState, useMemo, useState } from "react";
import { createQuoteAction, type QuoteState } from "@/modules/quotes/actions";
import { VAT_RATES, lineNet, money, quoteTotals } from "@/modules/quotes/calc";
import { ComboBox } from "@/shared/ui/combo-box";

type Customer = { party_id: string; name: string; customer_code: string | null; cuit: string | null; street: string | null; locality: string | null; province: string | null };
import type { ColorOpt } from "@/shared/ui/purchase-lines";
type Product = { colors?: ColorOpt[]; variant_id: string; code: string; name: string; status: string; kind: string; vat_sale_rate: number | null; sale_unit: string | null; supplier_name: string | null; sale_price?: number | null };
type Line = { colors?: ColorOpt[]; key: number; variantId: string | null; code: string; description: string; quantity: string; unitPrice: string; discountPct: string; vatRate: number };
type Defaults = { issueDate: string; validUntil: string; category: string; paymentTerms: string; shippingTerms: string };

const num = (s: string) => { const n = Number(s.replace(",", ".")); return Number.isFinite(n) ? n : 0; };
const blank = (key: number): Line => ({ key, variantId: null, code: "", description: "", quantity: "1", unitPrice: "", discountPct: "0", vatRate: 21 });
const lbl = "block space-y-1.5 text-sm font-medium";
const fmtCuit = (c: string | null) => (c && c.length === 11 ? `${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}` : null);

export type QuoteInitial = {
  customer: Customer | null; lines: Line[]; hasLines: boolean; status: string;
  salesperson: string; customerNote: string; internalNote: string;
};
const STATUS_OPTS: [string, string][] = [["pending", "Pendiente"], ["accepted", "Aceptado"], ["rejected", "Rechazado"], ["expired", "Vencido"], ["draft", "Borrador"]];

export function QuoteForm({ defaults, categories, initial, saveAction, cancelHref = "/presupuestos" }: {
  defaults: Defaults; categories: string[]; initial?: QuoteInitial;
  saveAction?: (prev: QuoteState, fd: FormData) => Promise<QuoteState>; cancelHref?: string;
}) {
  const editing = !!initial;
  const showLines = !editing || initial.hasLines;
  const [state, action, pending] = useActionState<QuoteState, FormData>(saveAction ?? createQuoteAction, { error: null });
  const [customer, setCustomer] = useState<Customer | null>(initial?.customer ?? null);
  const [customerText, setCustomerText] = useState("");
  const [status, setStatus] = useState(initial?.status ?? "pending");
  const [lines, setLines] = useState<Line[]>(initial?.lines.length ? initial.lines : [blank(1)]);
  const [next, setNext] = useState((initial?.lines.length ?? 1) + 1);
  const [f, setF] = useState({ ...defaults, salesperson: initial?.salesperson ?? "", customerNote: initial?.customerNote ?? "", internalNote: initial?.internalNote ?? "" });
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));
  const upd = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const parsed = useMemo(() => lines.map((l) => ({ quantity: num(l.quantity), unitPrice: num(l.unitPrice), discountPct: num(l.discountPct), vatRate: l.vatRate })), [lines]);
  const totals = useMemo(() => quoteTotals(parsed), [parsed]);

  const payload = JSON.stringify({
    customer_id: customer?.party_id ?? "", issue_date: f.issueDate, valid_until: f.validUntil, category: f.category,
    salesperson: f.salesperson, payment_terms: f.paymentTerms, shipping_terms: f.shippingTerms,
    customer_note: f.customerNote, internal_note: f.internalNote,
    ...(editing ? { status } : {}),
    ...(showLines ? { lines: lines.filter((l) => l.description.trim()).map((l) => ({
      variant_id: l.variantId, code: l.code || null, description: l.description, quantity: num(l.quantity),
      unit_price: num(l.unitPrice), discount_pct: num(l.discountPct), vat_rate: l.vatRate,
    })) } : {}),
  });

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="payload" value={payload} />

      <section className="glass relative z-30 space-y-4 rounded-2xl p-5">
        <h2 className="text-base font-semibold">Cliente</h2>
        {customer ? (
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-line p-3 text-sm">
            <div>
              <div className="font-medium">{customer.name} <span className="font-mono text-xs text-muted">{customer.customer_code}</span></div>
              <div className="text-muted">{[fmtCuit(customer.cuit), customer.street, customer.locality, customer.province].filter(Boolean).join(" · ") || "Sin más datos cargados"}</div>
            </div>
            <button type="button" className="btn-ghost py-1.5" onClick={() => { setCustomer(null); setCustomerText(""); }}>Cambiar</button>
          </div>
        ) : (
          <ComboBox<Customer> endpoint="/api/buscar/clientes" value={customerText} onText={setCustomerText} onPick={(c) => setCustomer(c)}
            placeholder="Buscar cliente por nombre, código o CUIT…" className="max-w-xl"
            render={(c) => <><span className="font-medium">{c.name}</span> <span className="font-mono text-xs text-muted">{c.customer_code}</span>{c.locality && <span className="text-xs text-muted"> · {c.locality}</span>}</>} />
        )}
      </section>

      <section className="glass rounded-2xl p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className={lbl}>Emisión<input type="date" required value={f.issueDate} onChange={(e) => set("issueDate", e.target.value)} className="field w-full font-normal" /></label>
          <label className={lbl}>Vencimiento<input type="date" value={f.validUntil} onChange={(e) => set("validUntil", e.target.value)} className="field w-full font-normal" /></label>
          <label className={lbl}>Categoría
            <select value={f.category} onChange={(e) => set("category", e.target.value)} className="field w-full font-normal">{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
          {editing && initial.status !== "converted" && <label className={lbl}>Estado
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="field w-full font-normal">{STATUS_OPTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>}
          <label className={lbl}>Vendedor<input value={f.salesperson} onChange={(e) => set("salesperson", e.target.value)} className="field w-full font-normal" /></label>
        </div>
      </section>

      {!showLines && <p className="glass rounded-2xl p-5 text-sm text-muted">Este presupuesto viene de Contagram y no tiene detalle de productos, así que acá solo se editan sus datos y su estado. El total no cambia.</p>}
      {showLines && <section className="glass relative z-20 rounded-2xl p-5">
        <h2 className="mb-3 text-base font-semibold">Productos</h2>
        <div className="space-y-3">
          {lines.map((l, i) => {
            const net = lineNet(parsed[i]);
            return (
              <div key={l.key} className="grid items-end gap-2 rounded-xl border border-line p-3 lg:grid-cols-[minmax(0,1fr)_5.5rem_8rem_5.5rem_5.5rem_8rem_2.5rem]">
                <label className={lbl}>{i === 0 ? "Producto o descripción" : <span className="sr-only">Producto o descripción</span>}
                  <ComboBox<Product> endpoint="/api/buscar/productos" value={l.description} placeholder="Buscar producto o escribir una descripción…"
                    onText={(v) => upd(l.key, { description: v, variantId: null, code: "", colors: undefined })}
                    onPick={(p) => upd(l.key, { colors: p.colors, variantId: p.variant_id, code: p.code, description: p.name, ...(p.sale_price != null ? { unitPrice: String(p.sale_price).replace(".", ",") } : {}), vatRate: p.vat_sale_rate !== null && (VAT_RATES as readonly number[]).includes(Number(p.vat_sale_rate)) ? Number(p.vat_sale_rate) : l.vatRate })}
                    render={(p) => <><span className="font-mono text-xs text-muted">{p.code}</span> <span className="font-medium">{p.name}</span>{p.colors && <span className="chip ml-2">{p.colors.length} colores</span>}{p.status === "review" && <span className="chip ml-2">por revisar</span>}</>} />
                  {l.code && <span className="font-mono text-xs font-normal text-muted">{l.code}</span>}
                  {l.colors && (
                    <select aria-label="Color" value={l.variantId ?? ""} className="field mt-1 w-full font-normal"
                      onChange={(e) => { const c = l.colors!.find((x) => x.variant_id === e.target.value); if (c) upd(l.key, { variantId: c.variant_id, code: c.code, description: c.name, ...(c.sale_price != null ? { unitPrice: String(c.sale_price).replace(".", ",") } : {}) }); }}>
                      {l.colors.map((c) => <option key={c.variant_id} value={c.variant_id}>{c.color ?? "Estándar"} · {c.code}</option>)}
                    </select>)}
                </label>
                <label className={lbl}>{i === 0 ? "Cantidad" : <span className="sr-only">Cantidad</span>}<input inputMode="decimal" value={l.quantity} onChange={(e) => upd(l.key, { quantity: e.target.value })} className="field w-full text-right font-normal" /></label>
                <label className={lbl}>{i === 0 ? "Precio unitario" : <span className="sr-only">Precio unitario</span>}<input inputMode="decimal" value={l.unitPrice} placeholder="0,00" onChange={(e) => upd(l.key, { unitPrice: e.target.value })} className="field w-full text-right font-normal" /></label>
                <label className={lbl}>{i === 0 ? "% Bonif." : <span className="sr-only">Bonificación</span>}<input inputMode="decimal" value={l.discountPct} onChange={(e) => upd(l.key, { discountPct: e.target.value })} className="field w-full text-right font-normal" /></label>
                <label className={lbl}>{i === 0 ? "IVA" : <span className="sr-only">IVA</span>}
                  <select value={l.vatRate} onChange={(e) => upd(l.key, { vatRate: Number(e.target.value) })} className="field w-full font-normal">{VAT_RATES.map((v) => <option key={v} value={v}>{String(v).replace(".", ",")}%</option>)}</select></label>
                <div className="pb-2.5 text-right text-sm"><span className="text-xs text-muted">Subtotal</span><div className="font-medium">$ {money(net)}</div></div>
                <button type="button" aria-label="Quitar línea" title="Quitar línea" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                  className="btn-ghost px-0 py-2 disabled:opacity-40">✕</button>
              </div>
            );
          })}
        </div>
        <button type="button" className="btn-ghost mt-3" onClick={() => { setLines((ls) => [...ls, blank(next)]); setNext(next + 1); }}>Agregar producto</button>

        <dl className="mt-5 ml-auto max-w-sm space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-muted">Subtotal sin descuento</dt><dd>$ {money(totals.gross)}</dd></div>
          {totals.discount > 0 && <div className="flex justify-between"><dt className="text-muted">Descuento</dt><dd>− $ {money(totals.discount)}</dd></div>}
          <div className="flex justify-between"><dt className="text-muted">Importe neto</dt><dd>$ {money(totals.net)}</dd></div>
          {totals.byVat.filter(([r]) => r > 0).map(([r, v]) => <div key={r} className="flex justify-between"><dt className="text-muted">IVA {String(r).replace(".", ",")}%</dt><dd>$ {money(v.vat)}</dd></div>)}
          <div className="flex justify-between border-t border-line pt-2 text-base font-semibold"><dt>Total</dt><dd>$ {money(totals.total)}</dd></div>
        </dl>
      </section>}

      <section className="glass rounded-2xl p-5">
        <div className="grid gap-4 lg:grid-cols-2">
          <label className={lbl}>Formas de pago<textarea rows={3} value={f.paymentTerms} onChange={(e) => set("paymentTerms", e.target.value)} className="field w-full font-normal" /></label>
          <label className={lbl}>Métodos de envío<textarea rows={3} value={f.shippingTerms} onChange={(e) => set("shippingTerms", e.target.value)} className="field w-full font-normal" /></label>
          <label className={lbl}>Observaciones para el cliente (salen en el PDF)<textarea rows={3} value={f.customerNote} onChange={(e) => set("customerNote", e.target.value)} className="field w-full font-normal" /></label>
          <label className={lbl}>Nota interna (no sale en el PDF)<textarea rows={3} value={f.internalNote} onChange={(e) => set("internalNote", e.target.value)} className="field w-full font-normal" /></label>
        </div>
      </section>

      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <div className="flex justify-end gap-3">
        <a href={cancelHref} className="btn-ghost">Cancelar</a>
        <button type="submit" disabled={pending || (!editing && !customer)} className="btn-primary">{pending ? "Guardando…" : editing ? "Guardar cambios" : "Guardar presupuesto"}</button>
      </div>
    </form>
  );
}
