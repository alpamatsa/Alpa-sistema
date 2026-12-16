import Link from "next/link";
import { notFound } from "next/navigation";
import { updateQuoteAction } from "@/modules/quotes/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { QuoteForm } from "../../nuevo/quote-form";

type Row = Record<string, string | number | null>;

export default async function EditarPresupuesto({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("quotes.read")) notFound();
  if (!perms.has("quotes.update")) {
    return <div className="space-y-3"><h1 className="text-[1.75rem] font-semibold tracking-tight">Editar presupuesto</h1>
      <p className="text-sm text-muted">Tu usuario no tiene permiso para editar presupuestos.</p><Link href={`/presupuestos/${id}`} className="btn-ghost inline-flex">Volver</Link></div>;
  }
  const supabase = await createClient();
  const [{ data: q }, { data: ls }, { data: cats }] = await Promise.all([
    supabase.from("v_quote_list").select("*").eq("id", id).maybeSingle(),
    supabase.from("quote_lines").select("variant_id,code_text,description,quantity,unit_price,discount_pct,vat_rate").eq("quote_id", id).order("line_no"),
    supabase.from("v_quote_list").select("category_text").limit(1000),
  ]);
  if (!q) notFound();
  const r = q as Row;
  let customer = null;
  if (r.customer_id) {
    const { data: c } = await supabase.from("v_party_list").select("party_id,name,customer_code,cuit,street,locality,province").eq("party_id", String(r.customer_id)).maybeSingle();
    customer = (c as { party_id: string; name: string; customer_code: string | null; cuit: string | null; street: string | null; locality: string | null; province: string | null } | null);
  }
  const categories = [...new Set([r.category_text as string | null, ...(cats ?? []).map((c) => c.category_text as string | null)].filter((x): x is string => !!x))];
  const lines = (ls ?? []).map((l, i) => ({
    key: i + 1, variantId: (l.variant_id as string | null), code: (l.code_text as string | null) ?? "", description: l.description as string,
    quantity: String(Number(l.quantity)), unitPrice: String(Number(l.unit_price)), discountPct: String(Number(l.discount_pct)), vatRate: Number(l.vat_rate),
  }));

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href={`/presupuestos/${id}`} className="text-sm text-muted hover:underline">Presupuesto {String(r.number).padStart(8, "0")}</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Editar presupuesto</h1>
      </header>
      <QuoteForm categories={categories} cancelHref={`/presupuestos/${id}`} saveAction={updateQuoteAction.bind(null, id)}
        defaults={{ issueDate: String(r.issue_date ?? ""), validUntil: String(r.valid_until ?? ""), category: String(r.category_text ?? ""),
          paymentTerms: String(r.payment_terms_text ?? ""), shippingTerms: String(r.shipping_terms_text ?? "") }}
        initial={{ customer, lines, hasLines: lines.length > 0, status: String(r.status), salesperson: String(r.salesperson_text ?? ""),
          customerNote: String(r.customer_note ?? ""), internalNote: String(r.internal_note ?? "") }} />
    </div>
  );
}
