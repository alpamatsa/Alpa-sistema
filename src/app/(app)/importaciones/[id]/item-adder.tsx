"use client";

import { useState } from "react";
import { addItemAction } from "@/modules/imports/actions";
import { ComboBox } from "@/shared/ui/combo-box";

type Product = { variant_id: string; code: string; name: string; status: string };

export function ItemAdder({ shipmentId, currency }: { shipmentId: string; currency: string }) {
  const [text, setText] = useState("");
  const [variant, setVariant] = useState<{ id: string; code: string } | null>(null);
  const lbl = "block space-y-1.5 text-sm font-medium";
  return (
    <form action={async (fd) => { await addItemAction(shipmentId, fd); setText(""); setVariant(null); }} className="grid items-end gap-2 rounded-xl border border-line p-3 lg:grid-cols-[minmax(0,1fr)_7rem_9rem_auto]">
      <input type="hidden" name="variant_id" value={variant?.id ?? ""} />
      <input type="hidden" name="code_text" value={variant?.code ?? ""} />
      <input type="hidden" name="description" value={text} />
      <label className={lbl}>Producto o descripción
        <ComboBox<Product> endpoint="/api/buscar/productos?flat=1" value={text} placeholder="Buscar producto o escribir una descripción…"
          onText={(v) => { setText(v); setVariant(null); }} onPick={(p) => { setText(p.name); setVariant({ id: p.variant_id, code: p.code }); }}
          render={(p) => <><span className="font-mono text-xs text-muted">{p.code}</span> <span className="font-medium">{p.name}</span></>} />
      </label>
      <label className={lbl}>Cantidad<input name="quantity" inputMode="decimal" required className="field w-full text-right font-normal" /></label>
      <label className={lbl}>Precio unitario ({currency})<input name="unit_price" inputMode="decimal" required className="field w-full text-right font-normal" /></label>
      <button type="submit" className="btn-primary">Agregar</button>
    </form>
  );
}
