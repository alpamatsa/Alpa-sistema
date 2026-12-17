"use client";

import { useState } from "react";
import { ComboBox } from "@/shared/ui/combo-box";

type Supplier = { party_id: string; name: string; supplier_code: string | null; cuit: string | null; locality: string | null };

/** Selector de proveedor con busqueda; envia el id (supplier_id) y el nombre (supplier_name_text) en campos ocultos. */
export function SupplierPick({ initialId, initialName }: { initialId: string | null; initialName: string | null }) {
  const [id, setId] = useState(initialId ?? "");
  const [text, setText] = useState(initialName ?? "");
  return (
    <div className="space-y-1.5 sm:col-span-2">
      <span className="block text-sm font-medium">Proveedor</span>
      <input type="hidden" name="supplier_id" value={id} />
      <input type="hidden" name="supplier_name_text" value={text} />
      <ComboBox<Supplier> endpoint="/api/buscar/proveedores" value={text} placeholder="Buscar proveedor por nombre, código o CUIT…" className="max-w-xl"
        onText={(v) => { setText(v); setId(""); }} onPick={(s) => { setId(s.party_id); setText(s.name); }}
        render={(s) => <><span className="font-medium">{s.name}</span> <span className="font-mono text-xs text-muted">{s.supplier_code}</span></>} />
      <span className="block text-xs text-muted">{id ? "Proveedor vinculado." : "Sin proveedor vinculado: si no está cargado, escribí el nombre igual."}</span>
    </div>
  );
}
