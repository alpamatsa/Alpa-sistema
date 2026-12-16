import Link from "next/link";
import { notFound } from "next/navigation";
import { updatePurchaseAction } from "@/modules/purchases/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { AmountRows } from "@/shared/ui/amount-rows";
import { Area, Card, Check, Confirm, EditForm, Field, Pick } from "@/shared/ui/edit-form";

const KIND: Record<string, string> = { invoice: "Factura", credit_note: "Nota de crédito", debit_note: "Nota de débito", internal: "Comprobante interno" };
const CONCEPTS: { key: string; label: string }[] = [{ key: "net_taxed", label: "Neto gravado" }, { key: "net_untaxed", label: "Neto no gravado" }, { key: "net_exempt", label: "Neto exento" },
  { key: "vat_21", label: "IVA 21 %" }, { key: "vat_10_5", label: "IVA 10,5 %" }, { key: "vat_27", label: "IVA 27 %" }, { key: "vat_5", label: "IVA 5 %" }, { key: "vat_2_5", label: "IVA 2,5 %" },
  { key: "perc_vat", label: "Percepción IVA" }, { key: "perc_iibb", label: "Percepción IIBB" }, { key: "other_taxes", label: "Otros impuestos" }, { key: "discount", label: "Descuento" }];
const fmt = (n: unknown) => Number(n ?? 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });

export default async function CompraFicha({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("purchases.read")) notFound();
  const canEdit = perms.has("purchases.update");
  const supabase = await createClient();
  const [{ data: d }, { data: cats }] = await Promise.all([
    supabase.from("v_purchase_document_list").select("*").eq("id", id).maybeSingle(),
    supabase.from("party_categories").select("id,name").order("name"),
  ]);
  if (!d) notFound();
  const sum = ["net_untaxed", "net_exempt", "net_taxed", "vat_2_5", "vat_5", "vat_10_5", "vat_21", "vat_27", "perc_vat", "perc_iibb", "other_taxes"].reduce((a, k) => a + Number(d[k] ?? 0), 0);
  const inconsistent = Math.abs(sum - Number(d.total)) > 0.02;

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/compras" className="text-sm text-muted hover:underline">Compras</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">{d.code} <span className="text-base font-normal text-muted">{KIND[d.doc_kind] ?? d.doc_kind} · {d.supplier_name}</span></h1>
        {inconsistent && <p className="text-sm text-amber-700 dark:text-amber-300">Los componentes suman $ {fmt(sum)} y el total dice $ {fmt(d.total)}: revisalo con el contador.</p>}
        {!canEdit && <p className="text-sm text-muted">Tu usuario puede ver este comprobante pero no editarlo.</p>}
      </header>
      <EditForm action={updatePurchaseAction.bind(null, id)} backHref="/compras">
        <fieldset disabled={!canEdit} className="space-y-5">
          <Card title="Comprobante">
            <Field name="issue_date" label="Fecha de emisión" type="date" value={d.issue_date} />
            <Field name="due_date" label="Vencimiento" type="date" value={d.due_date} />
            <Field name="invoice_type" label="Tipo (A, B, C…)" value={d.invoice_type} />
            <Field name="point_of_sale" label="Punto de venta" value={d.point_of_sale} />
            <Field name="doc_number" label="Número" value={d.doc_number} />
            <Pick name="category_id" label="Categoría" value={d.category_id} options={(cats ?? []).map((c) => [c.id as string, c.name as string])} empty="A confirmar" />
            <Field name="payment_method_text" label="Medio de pago" value={d.payment_method_text} />
            <Area name="products_text" label="Productos o detalle" value={d.products_text} />
            <Area name="internal_note" label="Nota interna" value={d.internal_note} />
            <details className="sm:col-span-2">
              <summary className="cursor-pointer text-sm font-medium text-muted">Período del servicio (opcional)</summary>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <Field name="service_from" label="Servicio desde" type="date" value={d.service_from} />
                <Field name="service_to" label="Servicio hasta" type="date" value={d.service_to} />
              </div>
            </details>
          </Card>
          <Card title="Moneda y tipo de cambio">
            <Pick name="currency_code" label="Moneda original" value={d.currency_code} options={[["ARS", "Pesos (ARS)"], ["USD", "Dólares (USD)"]]} />
            <Field name="exchange_rate" label="Tipo de cambio" value={d.exchange_rate} hint="Si es en dólares: BNA del día, editable." />
            <Field name="exchange_rate_source" label="Fuente del tipo de cambio" value={d.exchange_rate_source} />
            <Check name="currency_confirmed" label="Moneda confirmada (marcá esto cuando verificaste que es la moneda real del comprobante)" checked={!!d.currency_confirmed} />
          </Card>
          <Card title="Importes">
            <Field name="subtotal" label="Subtotal" value={fmt(d.subtotal)} />
            <Field name="total" label="Total" value={fmt(d.total)} />
            <AmountRows concepts={CONCEPTS} initial={CONCEPTS.filter((c) => Number(d[c.key] ?? 0) !== 0).map((c) => ({ key: c.key, amount: fmt(d[c.key]) }))} />
            <Confirm name="confirm_amounts" label="Confirmo que quiero cambiar los importes de este comprobante. El cambio queda registrado en la auditoría." />
          </Card>
        </fieldset>
      </EditForm>
    </div>
  );
}
