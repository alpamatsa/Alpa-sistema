import Link from "next/link";
import { notFound } from "next/navigation";
import { updatePurchaseAction } from "@/modules/purchases/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { PurchaseLinesField } from "@/shared/ui/purchase-lines";
import { PurchaseChargesField, type Charge, type ChargeConcept } from "@/shared/ui/purchase-charges";
import { AmountRows } from "@/shared/ui/amount-rows";
import { FileUpload } from "./file-upload";
import { ReceiveForm } from "./receive-form";
import { Area, Card, Check, Confirm, EditForm, Field, Pick } from "@/shared/ui/edit-form";

const KIND: Record<string, string> = { invoice: "Factura", credit_note: "Nota de crédito", debit_note: "Nota de débito", internal: "Comprobante interno" };
const CONCEPTS: { key: string; label: string }[] = [{ key: "net_taxed", label: "Neto gravado" }, { key: "net_untaxed", label: "Neto no gravado" }, { key: "net_exempt", label: "Neto exento" },
  { key: "vat_21", label: "IVA 21 %" }, { key: "vat_10_5", label: "IVA 10,5 %" }, { key: "vat_27", label: "IVA 27 %" }, { key: "vat_5", label: "IVA 5 %" }, { key: "vat_2_5", label: "IVA 2,5 %" },
  { key: "discount", label: "Descuento" }];
const fmt = (n: unknown) => Number(n ?? 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });

export default async function CompraFicha({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ archivo?: string }> }) {
  const { id } = await params;
  const { archivo } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("purchases.read")) notFound();
  const canEdit = perms.has("purchases.update");
  const supabase = await createClient();
  const [{ data: d }, { data: cats }, { data: pl }, { data: fileRow }, { data: cc }, { data: ch }, { data: rc }, { data: whs }] = await Promise.all([
    supabase.from("v_purchase_document_list").select("*").eq("id", id).maybeSingle(),
    supabase.from("party_categories").select("id,name").order("name"),
    supabase.from("purchase_document_lines").select("id,variant_id,description,quantity,unit_cost,discount_pct,vat_rate,product_variants(code)").eq("document_id", id).is("deleted_at", null).order("line_no"),
    supabase.from("purchase_documents").select("file_name,file_path").eq("id", id).maybeSingle(),
    supabase.from("purchase_charge_concepts").select("code,kind,label").eq("is_active", true).order("kind").order("sort_order"),
    supabase.from("purchase_document_charges").select("concept,amount").eq("document_id", id).is("deleted_at", null).order("line_no"),
    supabase.from("v_purchase_line_receipts").select("line_id,received").eq("document_id", id),
    supabase.from("warehouses").select("id,name").order("name"),
  ]);
  if (!d) notFound();
  const sum = ["net_untaxed", "net_exempt", "net_taxed", "vat_2_5", "vat_5", "vat_10_5", "vat_21", "vat_27", "perc_vat", "perc_iibb", "other_taxes", "interest"].reduce((a, k) => a + Number(d[k] ?? 0), 0);
  // Comprobantes importados: tienen los importes sin detalle, se muestran como un concepto genérico hasta que se elija el correcto
  const initialCharges: Charge[] = (ch ?? []).length
    ? (ch ?? []).map((c, i) => ({ key: i + 1, concept: c.concept as string, amount: fmt(c.amount) }))
    : ([["perc_iva", d.perc_vat], ["iibb_sin_detalle", d.perc_iibb], ["imp_sin_detalle", d.other_taxes], ["intereses", d.interest]] as [string, unknown][])
        .filter(([, a]) => Number(a ?? 0) > 0).map(([concept, a], i) => ({ key: i + 1, concept, amount: fmt(a) }));
  const inconsistent = Math.abs(sum - Number(d.total)) > 0.02;

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/compras" className="text-sm text-muted hover:underline">Compras</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">{d.code} <span className="text-base font-normal text-muted">{KIND[d.doc_kind] ?? d.doc_kind} · {d.supplier_name}</span></h1>
        {inconsistent && <p className="text-sm text-amber-700 dark:text-amber-300">Los componentes suman $ {fmt(sum)} y el total dice $ {fmt(d.total)}: revisalo con el contador.</p>}
        {!canEdit && <p className="text-sm text-muted">Tu usuario puede ver este comprobante pero no editarlo.</p>}
      </header>
      {archivo && <p role="alert" className="text-sm text-danger">La compra se guardó, pero el archivo no: {archivo}</p>}
      <section className="glass space-y-3 rounded-2xl p-5">
        <h2 className="text-base font-semibold">Factura o comprobante adjunto</h2>
        {fileRow?.file_path
          ? <p className="text-sm"><a href={`/compras/${id}/archivo`} target="_blank" rel="noreferrer" className="text-brand-fg underline">{(fileRow.file_name as string) || "Ver archivo"}</a></p>
          : <p className="text-sm text-muted">Todavía no hay archivo adjunto. PDF, JPG o PNG de hasta 4 MB.</p>}
        {(canEdit || perms.has("purchases.create")) && <FileUpload docId={id} hasFile={!!fileRow?.file_path} />}
      </section>
      {canEdit && d.doc_kind !== "credit_note" && (pl ?? []).some((l) => l.variant_id) && (
        <section className="glass space-y-3 rounded-2xl p-5">
          <h2 className="text-base font-semibold">Recepción de mercadería</h2>
          <ReceiveForm docId={id} warehouses={(whs ?? []) as { id: string; name: string }[]} today={new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" })}
            lines={(pl ?? []).filter((l) => l.variant_id).map((l) => ({ id: l.id as string, code: ((l.product_variants as unknown as { code: string } | null)?.code) ?? "", description: l.description as string,
              ordered: Number(l.quantity), received: Number((rc ?? []).find((r) => r.line_id === l.id)?.received ?? 0) }))} />
        </section>
      )}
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
          <section className="glass relative z-20 rounded-2xl p-5">
            <h2 className="mb-3 text-base font-semibold">Productos</h2>
            {d.products_text && <p className="mb-3 text-sm text-muted">Texto importado de Contagram: <span className="text-fg">{d.products_text}</span></p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <PurchaseLinesField initial={(pl ?? []).map((l, i) => ({ key: i + 1, variantId: l.variant_id as string | null,
                code: ((l.product_variants as unknown as { code: string } | null)?.code) ?? "", description: l.description as string,
                quantity: String(Number(l.quantity)), unitCost: String(Number(l.unit_cost)), discountPct: String(Number(l.discount_pct ?? 0)), vatRate: Number(l.vat_rate) }))} />
            </div>
            <p className="mt-3 text-xs text-muted">Los productos no cambian los importes del comprobante: esos se editan abajo.</p>
          </section>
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
            <div className="space-y-2 sm:col-span-2">
              <h3 className="text-sm font-medium">Percepciones, impuestos e intereses</h3>
              <PurchaseChargesField concepts={(cc ?? []) as ChargeConcept[]} initial={initialCharges} />
            </div>
            <Confirm name="confirm_amounts" label="Confirmo que quiero cambiar los importes de este comprobante. El cambio queda registrado en la auditoría." />
          </Card>
        </fieldset>
      </EditForm>
    </div>
  );
}
