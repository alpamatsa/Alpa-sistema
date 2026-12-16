import Link from "next/link";
import { notFound } from "next/navigation";
import { quoteTotals, money } from "@/modules/quotes/calc";
import { convertQuoteAction } from "@/modules/quotes/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";

type Row = Record<string, string | number | null>;
const date = (d: unknown) => (typeof d === "string" && d ? d.split("-").reverse().join("/") : "—");
const ars = (v: unknown) => `$ ${money(Number(v ?? 0))}`;
const STATUS: Record<string, string> = { draft: "Borrador", pending: "Pendiente", accepted: "Aceptado", converted: "Venta", rejected: "Rechazado", expired: "Vencido", unknown: "Sin estado" };

export default async function PresupuestoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { id } = await params;
  const { err } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("quotes.read")) notFound();
  const supabase = await createClient();
  const [{ data: q }, { data: lines }, { data: soldAs }] = await Promise.all([
    supabase.from("v_quote_list").select("*").eq("id", id).maybeSingle(),
    supabase.from("quote_lines").select("line_no,code_text,description,quantity,unit_price,discount_pct,vat_rate").eq("quote_id", id).order("line_no"),
    perms.has("sales.read") ? supabase.from("sales").select("id,number").eq("quote_id", id).is("deleted_at", null).neq("status", "cancelled").maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!q) notFound();
  const r = q as Row;
  const ls = (lines ?? []) as Row[];
  const t = quoteTotals(ls.map((l) => ({ quantity: Number(l.quantity), unitPrice: Number(l.unit_price), discountPct: Number(l.discount_pct), vatRate: Number(l.vat_rate) })));
  const Field = ({ k, v }: { k: string; v: unknown }) => <div><dt className="text-xs text-muted">{k}</dt><dd className="text-sm">{v === null || v === undefined || v === "" ? "—" : String(v)}</dd></div>;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Link href="/presupuestos" className="text-sm text-muted hover:underline">Presupuestos</Link>
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Presupuesto {String(r.number).padStart(8, "0")}</h1>
          <p className="text-sm text-muted">{STATUS[String(r.status)] ?? String(r.status)} · {r.customer_name}</p>
        </div>
        <div className="flex gap-2">
          {perms.has("quotes.update") && <Link href={`/presupuestos/${id}/editar`} className="btn-ghost">Editar</Link>}
          {ls.length > 0 && <a href={`/presupuestos/${id}/pdf`} target="_blank" className="btn-primary">Descargar PDF</a>}
        </div>
      </header>

      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      {soldAs && <p className="text-sm">Convertido en la venta <Link href={`/ventas/${soldAs.id}`} className="text-brand-fg hover:underline">N° {String(soldAs.number)}</Link>.</p>}

      <section className="glass rounded-2xl p-5">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field k="Cliente" v={r.customer_name} /><Field k="CUIT/DNI" v={r.customer_tax_id_text} />
          <Field k="Emisión" v={date(r.issue_date)} /><Field k="Vencimiento" v={date(r.valid_until)} />
          <Field k="Categoría" v={r.category_text} /><Field k="Vendedor" v={r.salesperson_text} />
          <Field k="Domicilio" v={[r.address_text, r.locality_text, r.province_text].filter(Boolean).join(", ")} /><Field k="Teléfono" v={r.phone_text} />
        </dl>
      </section>

      <section className="glass rounded-2xl p-5">
        <h2 className="mb-3 text-base font-semibold">Detalle</h2>
        {ls.length === 0 ? (
          <p className="text-sm text-muted">Este presupuesto viene de Contagram y solo se importó el encabezado: el detalle de productos no está cargado, por eso no hay PDF.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-muted"><th className="py-2 pr-3">Código</th><th className="pr-3">Descripción</th><th className="pr-3 text-right">Cant.</th><th className="pr-3 text-right">Precio unit.</th><th className="pr-3 text-right">% Bonif.</th><th className="pr-3 text-right">IVA</th><th className="text-right">Subtotal</th></tr></thead>
              <tbody>{ls.map((l) => (
                <tr key={String(l.line_no)} className="border-t border-line">
                  <td className="py-2 pr-3 font-mono text-xs">{l.code_text ?? ""}</td><td className="pr-3">{l.description}</td>
                  <td className="pr-3 text-right">{Number(l.quantity).toLocaleString("es-AR")}</td><td className="pr-3 text-right">{ars(l.unit_price)}</td>
                  <td className="pr-3 text-right">{Number(l.discount_pct).toLocaleString("es-AR")}%</td><td className="pr-3 text-right">{Number(l.vat_rate).toLocaleString("es-AR")}%</td>
                  <td className="text-right">{ars(Number(l.quantity) * Number(l.unit_price) * (1 - Number(l.discount_pct) / 100))}</td>
                </tr>))}</tbody>
            </table>
          </div>
        )}
        <dl className="mt-5 ml-auto max-w-sm space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-muted">Importe neto</dt><dd>{ars(r.subtotal_net)}</dd></div>
          {([["IVA 2,5%", r.vat_2_5], ["IVA 5%", r.vat_5], ["IVA 10,5%", r.vat_10_5], ["IVA 21%", r.vat_21], ["IVA 27%", r.vat_27]] as const).filter(([, v]) => Number(v) > 0).map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted">{k}</dt><dd>{ars(v)}</dd></div>)}
          <div className="flex justify-between border-t border-line pt-2 text-base font-semibold"><dt>Total</dt><dd>{ars(r.total)}</dd></div>
          {ls.length > 0 && Math.abs(t.total - Number(r.total)) > 0.01 && <p className="text-xs text-danger">El total guardado difiere del recalculado ({ars(t.total)}).</p>}
        </dl>
      </section>

      {perms.has("quotes.update") && perms.has("sales.create") && r.status !== "converted" && !soldAs && ls.length > 0 && r.customer_id && (
        <form action={convertQuoteAction.bind(null, id)} className="glass space-y-3 rounded-2xl p-5">
          <h2 className="text-base font-semibold">Convertir en venta</h2>
          <p className="text-sm text-muted">Se crea una venta con el mismo cliente, productos e importes, y el presupuesto pasa a «Venta». Por ahora no descuenta stock ni guarda costos.</p>
          <label className="block max-w-xs space-y-1.5 text-sm font-medium">Fecha de la venta
            <input type="date" name="sale_date" defaultValue={new Date().toISOString().slice(0, 10)} className="field w-full font-normal" />
          </label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirm" className="h-4 w-4" />Confirmo que quiero convertir este presupuesto en venta</label>
          <button type="submit" className="btn-primary">Convertir en venta</button>
        </form>
      )}

      <section className="glass grid gap-4 rounded-2xl p-5 lg:grid-cols-2">
        <Field k="Formas de pago" v={r.payment_terms_text} /><Field k="Métodos de envío" v={r.shipping_terms_text} />
        <Field k="Observaciones para el cliente" v={r.customer_note} /><Field k="Nota interna" v={r.internal_note} />
      </section>
    </div>
  );
}
