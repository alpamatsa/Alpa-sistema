"use client";

import { useActionState, useState } from "react";
import { createPurchaseAction, type PurchaseState } from "@/modules/purchases/create";
import { ComboBox } from "@/shared/ui/combo-box";
import { PurchaseLines, blankLine, linesPayload, type PLine } from "@/shared/ui/purchase-lines";

type Supplier = { party_id: string; name: string; supplier_code: string | null; cuit: string | null; locality: string | null };
const lbl = "block space-y-1.5 text-sm font-medium";

export function PurchaseForm({ today, categories }: { today: string; categories: [string, string][] }) {
  const [state, action, pending] = useActionState<PurchaseState, FormData>(createPurchaseAction, { error: null });
  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [text, setText] = useState("");
  const [lines, setLines] = useState<PLine[]>([blankLine(1)]);
  const [f, setF] = useState({ doc_kind: "invoice", invoice_type: "", point_of_sale: "", doc_number: "", issue_date: today, due_date: "", currency_code: "ARS",
    exchange_rate: "", exchange_rate_source: "", category_id: "", payment_method_text: "", internal_note: "" });
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));
  const payload = JSON.stringify({ ...f, supplier_id: supplier?.party_id ?? "", lines: linesPayload(lines) });

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="payload" value={payload} />
      <section className="glass relative z-30 space-y-4 rounded-2xl p-5">
        <h2 className="text-base font-semibold">Proveedor</h2>
        {supplier ? (
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-line p-3 text-sm">
            <div><div className="font-medium">{supplier.name} <span className="font-mono text-xs text-muted">{supplier.supplier_code}</span></div>
              <div className="text-muted">{[supplier.cuit, supplier.locality].filter(Boolean).join(" · ") || "Sin más datos cargados"}</div></div>
            <button type="button" className="btn-ghost py-1.5" onClick={() => { setSupplier(null); setText(""); }}>Cambiar</button>
          </div>
        ) : (
          <ComboBox<Supplier> endpoint="/api/buscar/proveedores" value={text} onText={setText} onPick={setSupplier} placeholder="Buscar proveedor por nombre, código o CUIT…" className="max-w-xl"
            render={(s) => <><span className="font-medium">{s.name}</span> <span className="font-mono text-xs text-muted">{s.supplier_code}</span></>} />
        )}
      </section>

      <section className="glass rounded-2xl p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className={lbl}>Tipo de comprobante
            <select value={f.doc_kind} onChange={(e) => set("doc_kind", e.target.value)} className="field w-full font-normal">
              <option value="invoice">Factura</option><option value="credit_note">Nota de crédito</option><option value="debit_note">Nota de débito</option><option value="internal">Comprobante interno (sin factura)</option></select></label>
          <label className={lbl}>Letra<input value={f.invoice_type} maxLength={5} onChange={(e) => set("invoice_type", e.target.value)} className="field w-full font-normal" placeholder="A, B, C…" /></label>
          <label className={lbl}>Punto de venta<input value={f.point_of_sale} onChange={(e) => set("point_of_sale", e.target.value)} className="field w-full font-normal" /></label>
          <label className={lbl}>Número<input value={f.doc_number} onChange={(e) => set("doc_number", e.target.value)} className="field w-full font-normal" /></label>
          <label className={lbl}>Emisión<input type="date" required value={f.issue_date} onChange={(e) => set("issue_date", e.target.value)} className="field w-full font-normal" /></label>
          <label className={lbl}>Vencimiento<input type="date" value={f.due_date} onChange={(e) => set("due_date", e.target.value)} className="field w-full font-normal" /></label>
          <label className={lbl}>Categoría
            <select value={f.category_id} onChange={(e) => set("category_id", e.target.value)} className="field w-full font-normal"><option value="">A confirmar</option>{categories.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
          <label className={lbl}>Medio de pago<input value={f.payment_method_text} onChange={(e) => set("payment_method_text", e.target.value)} className="field w-full font-normal" /></label>
          <label className={lbl}>Moneda
            <select value={f.currency_code} onChange={(e) => set("currency_code", e.target.value)} className="field w-full font-normal"><option value="ARS">Pesos (ARS)</option><option value="USD">Dólares (USD)</option></select></label>
          {f.currency_code === "USD" && <>
            <label className={lbl}>Tipo de cambio<input inputMode="decimal" value={f.exchange_rate} onChange={(e) => set("exchange_rate", e.target.value)} className="field w-full font-normal" placeholder="BNA del día" /></label>
            <label className={lbl}>Fuente del tipo de cambio<input value={f.exchange_rate_source} onChange={(e) => set("exchange_rate_source", e.target.value)} className="field w-full font-normal" placeholder="BNA vendedor" /></label></>}
        </div>
        {f.doc_kind === "internal" && <p className="mt-3 text-xs text-muted">Los comprobantes internos no llevan IVA y solo los ve quien tenga permiso para comprobantes internos.</p>}
      </section>

      <section className="glass relative z-20 rounded-2xl p-5">
        <h2 className="mb-3 text-base font-semibold">Productos</h2>
        <PurchaseLines lines={lines} onChange={setLines} noVat={f.doc_kind === "internal"} />
        <p className="mt-3 text-xs text-muted">Los importes del comprobante se calculan con estos renglones. Si la factura trae percepciones u otros impuestos, los cargás después en "Editar".</p>
      </section>

      <section className="glass rounded-2xl p-5">
        <label className={lbl}>Factura o comprobante (PDF, JPG o PNG, hasta 4 MB)
          <input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="field w-full max-w-xl font-normal" />
        </label>
        <p className="mt-1.5 text-xs text-muted">Opcional. Se guarda con la compra y la ven solo quienes pueden ver este comprobante.</p>
      </section>

      <section className="glass rounded-2xl p-5">
        <label className={lbl}>Nota interna<textarea rows={3} value={f.internal_note} onChange={(e) => set("internal_note", e.target.value)} className="field w-full font-normal" /></label>
      </section>

      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      <div className="flex justify-end gap-3">
        <a href="/compras" className="btn-ghost">Cancelar</a>
        <button type="submit" disabled={pending || !supplier} className="btn-primary">{pending ? "Guardando…" : "Guardar compra"}</button>
      </div>
    </form>
  );
}
