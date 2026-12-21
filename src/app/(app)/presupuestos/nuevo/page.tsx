import Link from "next/link";
import { QUOTE_DEFAULTS } from "@/shared/config/company";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { QuoteForm } from "./quote-form";

const iso = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });

export default async function NuevoPresupuestoPage() {
  if (!(await getMyPermissions()).has("quotes.create")) {
    return (
      <div className="space-y-3">
        <h1 className="text-[1.75rem] font-semibold tracking-tight">Nuevo presupuesto</h1>
        <p className="text-sm text-muted">Tu usuario no tiene permiso para crear presupuestos. Pedíselo al administrador.</p>
        <Link href="/presupuestos" className="btn-ghost inline-flex">Volver a presupuestos</Link>
      </div>
    );
  }
  const supabase = await createClient();
  const { data } = await supabase.from("v_quote_list").select("category_text").limit(1000);
  const categories = [...new Set([QUOTE_DEFAULTS.category, ...(data ?? []).map((r) => r.category_text as string | null).filter((x): x is string => !!x)])];
  const today = new Date();
  const until = new Date(today.getTime() + QUOTE_DEFAULTS.validDays * 86400000);

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Nuevo presupuesto</h1>
        <p className="max-w-3xl text-sm text-muted">Elegí el cliente, agregá los productos y guardá. Después podés descargar el PDF. Al elegir un producto se completa el precio de venta sin IVA de la lista general; podés cambiarlo. Si un producto no tiene precio cargado, queda vacío para completarlo a mano.</p>
      </header>
      <QuoteForm categories={categories} defaults={{
        issueDate: iso(today), validUntil: iso(until), category: QUOTE_DEFAULTS.category,
        paymentTerms: QUOTE_DEFAULTS.paymentTerms, shippingTerms: QUOTE_DEFAULTS.shippingTerms }} />
    </div>
  );
}
