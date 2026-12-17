"use client";

import { useRef, useState } from "react";
import { ComboBox } from "@/shared/ui/combo-box";

type SaleHit = { id: string; number: number; date: string | null; customer_id: string | null; customer_name: string | null; total: number | null; currency: string | null; quote_number: number | null; phone: string | null; address: string | null };
type Linked = { saleId: string | null; saleNumber: string; quoteNumber: string; customerId: string; customerName: string };

const ars = (n: number | null, cur: string | null) => (n === null ? "" : `${cur === "USD" ? "US$" : "$"} ${Number(n).toLocaleString("es-AR", { maximumFractionDigits: 0 })}`);

/** Vincula la obra con una venta: al elegirla completa cliente, presupuesto, venta, nombre, teléfono y dirección. */
export function SaleLink({ initial }: { initial: { saleId?: string | null; saleNumber?: string | number | null; quoteNumber?: string | number | null; customerId?: string | null; customerName?: string | null } }) {
  const box = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("");
  const [v, setV] = useState<Linked>({ saleId: initial.saleId ?? null, saleNumber: String(initial.saleNumber ?? ""), quoteNumber: String(initial.quoteNumber ?? ""), customerId: initial.customerId ?? "", customerName: initial.customerName ?? "" });

  // Completa solo los campos vacios del formulario, para no pisar lo que ya escribieron.
  function fill(name: string, value: string | null) {
    const el = box.current?.closest("form")?.elements.namedItem(name);
    if (value && el instanceof HTMLInputElement && el.value.trim() === "") el.value = value;
  }
  function pick(s: SaleHit) {
    setV({ saleId: s.id, saleNumber: String(s.number), quoteNumber: s.quote_number === null ? "" : String(s.quote_number), customerId: s.customer_id ?? "", customerName: s.customer_name ?? "" });
    setText("");
    fill("title", s.customer_name); fill("phone", s.phone); fill("address", s.address);
  }
  const linked = v.saleNumber !== "";
  return (
    <div ref={box} className="space-y-2 sm:col-span-2">
      <span className="block text-sm font-medium">Venta</span>
      <input type="hidden" name="sale_number" value={v.saleNumber} />
      <input type="hidden" name="quote_number" value={v.quoteNumber} />
      <input type="hidden" name="customer_id" value={v.customerId} />
      <input type="hidden" name="customer_name_text" value={v.customerName} />
      {linked ? (
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-line p-3 text-sm">
          <div className="space-y-0.5">
            <div className="font-medium">{v.customerName || "Cliente sin nombre"}</div>
            <div className="text-muted">Venta {v.saleNumber}{v.quoteNumber && ` · Presupuesto ${v.quoteNumber}`}</div>
            {v.saleId && <a href={`/ventas/${v.saleId}/pdf`} target="_blank" rel="noreferrer" className="text-brand-fg underline">Detalle de venta (PDF)</a>}
          </div>
          <button type="button" className="btn-ghost py-1.5" onClick={() => setV({ ...v, saleId: null, saleNumber: "", quoteNumber: "" })}>Cambiar venta</button>
        </div>
      ) : (
        <>
          <ComboBox<SaleHit> endpoint="/api/buscar/ventas" value={text} onText={setText} onPick={pick} placeholder="Buscar venta por número o cliente…" className="max-w-xl"
            render={(s) => <><span className="font-medium">Venta {s.number}</span> <span className="text-muted">{s.customer_name}</span> <span className="text-xs text-muted">{ars(s.total, s.currency)}</span></>} />
          <span className="block text-xs text-muted">{v.customerName ? `Cliente actual: ${v.customerName}. ` : ""}Al elegir la venta se completan el cliente, el presupuesto, el teléfono y la dirección.</span>
        </>
      )}
    </div>
  );
}
