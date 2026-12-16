"use client";

import { useState } from "react";
import { ComboBox } from "@/shared/ui/combo-box";

type Customer = { party_id: string; name: string; customer_code: string | null; locality: string | null };

/** Selector de cliente con busqueda; envia el id elegido en un campo oculto. */
export function CustomerPick({ name, initialId, initialName }: { name: string; initialId: string | null; initialName: string | null }) {
  const [id, setId] = useState(initialId ?? "");
  const [text, setText] = useState(initialName ?? "");
  return (
    <div className="space-y-1.5 sm:col-span-2">
      <span className="block text-sm font-medium">Cliente</span>
      <input type="hidden" name={name} value={id} />
      <ComboBox<Customer> endpoint="/api/buscar/clientes" value={text} placeholder="Buscar cliente por nombre, código o CUIT…" className="max-w-xl"
        onText={(v) => { setText(v); setId(""); }} onPick={(c) => { setId(c.party_id); setText(c.name); }}
        render={(c) => <><span className="font-medium">{c.name}</span> <span className="font-mono text-xs text-muted">{c.customer_code}</span>{c.locality && <span className="text-xs text-muted"> · {c.locality}</span>}</>} />
      <span className="block text-xs text-muted">{id ? "Cliente vinculado." : "Sin cliente vinculado: escribí para buscar y elegí uno de la lista."}</span>
    </div>
  );
}
