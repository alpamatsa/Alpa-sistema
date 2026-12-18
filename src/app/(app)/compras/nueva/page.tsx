import Link from "next/link";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import type { ChargeConcept } from "@/shared/ui/purchase-charges";
import { PurchaseForm } from "./purchase-form";

export default async function NuevaCompraPage() {
  if (!(await getMyPermissions()).has("purchases.create")) {
    return (
      <div className="space-y-3">
        <h1 className="text-[1.75rem] font-semibold tracking-tight">Nueva compra</h1>
        <p className="text-sm text-muted">Tu usuario no tiene permiso para crear compras. Pedíselo al administrador.</p>
        <Link href="/compras" className="btn-ghost inline-flex">Volver a compras</Link>
      </div>
    );
  }
  const supabase = await createClient();
  const { data: cats } = await supabase.from("party_categories").select("id,name").order("name");
  const { data: cc } = await supabase.from("purchase_charge_concepts").select("code,kind,label").eq("is_active", true).order("kind").order("sort_order");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Nueva compra</h1>
        <p className="max-w-3xl text-sm text-muted">Elegí el proveedor, cargá el comprobante y agregá los productos de la lista. Los importes se calculan con los renglones.</p>
      </header>
      <PurchaseForm concepts={(cc ?? []) as ChargeConcept[]} today={today} categories={(cats ?? []).map((c) => [c.id as string, c.name as string])} />
    </div>
  );
}
