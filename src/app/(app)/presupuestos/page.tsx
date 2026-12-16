import Link from "next/link";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import type { PickerColumn } from "@/shared/ui/column-picker";
import { FilterPanel, SelectF, TextF, unique } from "@/shared/ui/filter-kit";
import { ErrorBox, ListHeader, PAGE_SIZE, Pagination, TableShell, cleanQuery, pageFrom, td, th } from "@/shared/ui/list-kit";

type Row = Record<string, string | number | boolean | null>;
const FIELDS = ["q", "num", "cli", "cat", "estado", "usuario", "vend", "etq", "nota", "vinc", "emd", "emh", "vd", "vh"] as const;
type Filters = Record<(typeof FIELDS)[number], string>;

const STATUS: Record<string, string> = {
  draft: "Borrador", pending: "Pendiente", accepted: "Aceptado", converted: "Venta",
  rejected: "Rechazado", expired: "Vencido", unknown: "Sin estado",
};
const STATUS_CLASS: Record<string, string> = {
  converted: "!bg-emerald-500/15 !text-emerald-700 dark:!text-emerald-300", pending: "!bg-amber-500/15 !text-amber-700 dark:!text-amber-300",
  accepted: "!bg-emerald-500/15 !text-emerald-700 dark:!text-emerald-300", rejected: "!bg-danger/15 !text-danger",
};
const ars = (v: unknown) =>
  v === null || v === undefined ? "—" : `$ ${Number(v).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (d: unknown) => (typeof d === "string" && d ? d.split("-").reverse().join("/") : "—");
const dash = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
const clip = (v: unknown) => <div className="max-w-xs truncate" title={String(v ?? "")}>{dash(v)}</div>;
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

const COLS: (PickerColumn & { right?: boolean; cell: (r: Row) => React.ReactNode })[] = [
  { key: "estado", label: "Estado", cell: (r) => <span className={`chip ${STATUS_CLASS[String(r.status)] ?? ""}`}>{STATUS[String(r.status)] ?? String(r.status)}</span> },
  { key: "numero", label: "N° de presupuesto", cell: (r) => <Link href={`/presupuestos/${r.id}`} className="font-mono text-xs text-brand hover:underline">{String(r.number).padStart(8, "0")}</Link> },
  { key: "emision", label: "Emisión", cell: (r) => date(r.issue_date) },
  { key: "venc", label: "Vencimiento", cell: (r) => date(r.valid_until) },
  { key: "cliente", label: "Cliente", cell: (r) => <>{dash(r.customer_name)}{!r.customer_id && <span className="ml-2 text-xs text-muted">sin vincular</span>}</> },
  { key: "codcli", label: "Código de cliente", hidden: true, cell: (r) => dash(r.customer_code) },
  { key: "cuit", label: "CUIT/DNI", hidden: true, cell: (r) => dash(r.customer_tax_id_text) },
  { key: "categoria", label: "Categoría", cell: (r) => dash(r.category_text) },
  { key: "total", label: "Total", right: true, cell: (r) => ars(r.total) },
  { key: "usuario", label: "Usuario", cell: (r) => dash(r.created_by_text) },
  { key: "vendedor", label: "Vendedor", hidden: true, cell: (r) => dash(r.salesperson_text) },
  { key: "lista", label: "Lista de precios", hidden: true, cell: (r) => dash(r.price_list_text) },
  { key: "svd", label: "Servicio desde", hidden: true, cell: (r) => date(r.service_from) },
  { key: "svh", label: "Servicio hasta", hidden: true, cell: (r) => date(r.service_to) },
  { key: "subbruto", label: "Subtotal sin descuento", hidden: true, right: true, cell: (r) => ars(r.subtotal_gross) },
  { key: "desc", label: "Descuento", hidden: true, right: true, cell: (r) => ars(r.discount) },
  { key: "subneto", label: "Subtotal con descuento", hidden: true, right: true, cell: (r) => ars(r.subtotal_net) },
  { key: "nogravado", label: "Neto no gravado", hidden: true, right: true, cell: (r) => ars(r.net_untaxed) },
  { key: "exento", label: "Neto exento", hidden: true, right: true, cell: (r) => ars(r.net_exempt) },
  { key: "gravado", label: "Neto gravado", hidden: true, right: true, cell: (r) => ars(r.net_taxed) },
  { key: "iva25", label: "IVA 2,5%", hidden: true, right: true, cell: (r) => ars(r.vat_2_5) },
  { key: "iva5", label: "IVA 5%", hidden: true, right: true, cell: (r) => ars(r.vat_5) },
  { key: "iva105", label: "IVA 10,5%", hidden: true, right: true, cell: (r) => ars(r.vat_10_5) },
  { key: "iva21", label: "IVA 21%", hidden: true, right: true, cell: (r) => ars(r.vat_21) },
  { key: "iva27", label: "IVA 27%", hidden: true, right: true, cell: (r) => ars(r.vat_27) },
  { key: "percIva", label: "Percepción IVA", hidden: true, right: true, cell: (r) => ars(r.perc_vat) },
  { key: "percIibb", label: "Percepción IIBB", hidden: true, right: true, cell: (r) => ars(r.perc_iibb) },
  { key: "internos", label: "Impuestos internos", hidden: true, right: true, cell: (r) => ars(r.internal_taxes) },
  { key: "municipales", label: "Impuestos municipales", hidden: true, right: true, cell: (r) => ars(r.municipal_taxes) },
  { key: "etiquetas", label: "Etiquetas", hidden: true, cell: (r) => dash(r.tags_text) },
  { key: "pago", label: "Formas de pago", hidden: true, cell: (r) => clip(r.payment_terms_text) },
  { key: "envio", label: "Métodos de envío", hidden: true, cell: (r) => clip(r.shipping_terms_text) },
  { key: "notacli", label: "Nota para el cliente", hidden: true, cell: (r) => clip(r.customer_note) },
  { key: "notaint", label: "Nota interna", hidden: true, cell: (r) => clip(r.internal_note) },
  { key: "dir", label: "Dirección", hidden: true, cell: (r) => clip(r.address_text) },
  { key: "loc", label: "Localidad", hidden: true, cell: (r) => dash(r.locality_text) },
  { key: "prov", label: "Provincia", hidden: true, cell: (r) => dash(r.province_text) },
  { key: "tel", label: "Teléfono", hidden: true, cell: (r) => dash(r.phone_text) },
  { key: "mail", label: "Correo electrónico", hidden: true, cell: (r) => clip(r.email_text) },
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyFilters(query: any, f: Filters) {
  if (f.q) query = query.or(`customer_name.ilike.%${f.q}%,customer_note.ilike.%${f.q}%,internal_note.ilike.%${f.q}%`);
  if (/^\d+$/.test(f.num)) query = query.eq("number", Number(f.num));
  if (f.cli) query = query.ilike("customer_name", `%${f.cli}%`);
  if (f.cat) query = query.eq("category_text", f.cat);
  if (f.estado) query = query.eq("status", f.estado);
  if (f.usuario) query = query.eq("created_by_text", f.usuario);
  if (f.vend) query = query.ilike("salesperson_text", `%${f.vend}%`);
  if (f.etq) query = query.ilike("tags_text", `%${f.etq}%`);
  if (f.nota) query = query.or(`customer_note.ilike.%${f.nota}%,internal_note.ilike.%${f.nota}%`);
  if (f.vinc === "si") query = query.not("customer_id", "is", null);
  if (f.vinc === "no") query = query.is("customer_id", null);
  if (isDate(f.emd)) query = query.gte("issue_date", f.emd);
  if (isDate(f.emh)) query = query.lte("issue_date", f.emh);
  if (isDate(f.vd)) query = query.gte("valid_until", f.vd);
  if (isDate(f.vh)) query = query.lte("valid_until", f.vh);
  return query;
}

export default async function PresupuestosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const canCreate = (await getMyPermissions()).has("quotes.create");
  const f = Object.fromEntries(FIELDS.map((k) => [k, cleanQuery(sp[k])])) as Filters;
  if (!STATUS[f.estado]) f.estado = "";
  if (f.vinc !== "si" && f.vinc !== "no") f.vinc = "";
  const page = pageFrom(sp.page);
  const from = (page - 1) * PAGE_SIZE;
  const active = FIELDS.some((k) => f[k]);
  const supabase = await createClient();

  const list = applyFilters(
    supabase.from("v_quote_list").select("*", { count: "exact" }).order("number", { ascending: false }).range(from, from + PAGE_SIZE - 1), f);

  // Resumen del conjunto filtrado (se lee de a 1.000 filas, el maximo de la base)
  async function totals() {
    const rows: Row[] = [];
    for (let i = 0; i < 30; i++) {
      const { data, error } = await applyFilters(
        supabase.from("v_quote_list").select("number,total,status").order("number").range(i * 1000, i * 1000 + 999), f);
      if (error) return null;
      rows.push(...((data ?? []) as Row[]));
      if ((data ?? []).length < 1000) break;
    }
    return rows;
  }

  const [{ data, count, error }, all, { data: opt }] = await Promise.all([
    list, totals(), supabase.from("v_quote_list").select("category_text,created_by_text").limit(1000),
  ]);
  const rows = (data ?? []) as Row[];
  const sum = { n: all?.length ?? 0, total: 0, venta: 0, nVenta: 0, abierto: 0, nAbierto: 0 };
  for (const r of all ?? []) {
    const t = Number(r.total ?? 0); sum.total += t;
    if (r.status === "converted") { sum.venta += t; sum.nVenta++; }
    if (r.status === "pending" || r.status === "accepted") { sum.abierto += t; sum.nAbierto++; }
  }
  const cats = unique((opt ?? []).map((o) => o.category_text as string | null));
  const users = unique((opt ?? []).map((o) => o.created_by_text as string | null));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <ListHeader title="Presupuestos" total={error ? null : count ?? 0}
          subtitle="Historial importado de Contagram más los presupuestos nuevos. Los de Contagram traen solo los totales: el detalle de productos no está cargado. Los importes figuran en pesos." />
        {canCreate && <Link href="/presupuestos/nuevo" className="btn-primary">Nuevo presupuesto</Link>}
      </div>

      <div className="glass grid grid-cols-2 divide-line rounded-2xl sm:grid-cols-4 sm:divide-x">
        {([["Cantidad de presupuestos", String(sum.n), ""], ["Total presupuestado", ars(sum.total), "text-brand-fg"],
          [`Convertidos en venta (${sum.nVenta})`, ars(sum.venta), "text-emerald-600 dark:text-emerald-400"],
          [`Abiertos (${sum.nAbierto})`, ars(sum.abierto), "text-amber-600 dark:text-amber-400"]] as const).map(([k, v, c]) => (
          <div key={k} className="px-4 py-3.5 text-center"><div className="text-xs text-muted">{k}</div><div className={`mt-1 text-lg font-semibold ${c}`}>{v}</div></div>
        ))}
      </div>

      <FilterPanel exportList="presupuestos" active={active} tableId="tabla-presupuestos" columns={COLS.map(({ key, label, hidden }) => ({ key, label, hidden }))}>
        <TextF name="q" title="Búsqueda general" value={f.q} placeholder="Cliente o notas" />
        <TextF name="num" title="N° de presupuesto" value={f.num} placeholder="8022" />
        <TextF name="cli" title="Cliente" value={f.cli} placeholder="Nombre" />
        <SelectF name="cat" title="Categoría" value={f.cat} options={cats} />
        <SelectF name="estado" title="Estado" value={f.estado} options={Object.entries(STATUS)} />
        <SelectF name="usuario" title="Usuario" value={f.usuario} options={users} />
        <TextF name="vend" title="Vendedor" value={f.vend} placeholder="Nombre" />
        <TextF name="etq" title="Etiquetas" value={f.etq} placeholder="Contiene…" />
        <TextF name="nota" title="Notas" value={f.nota} placeholder="Contiene…" />
        <SelectF name="vinc" title="Cliente vinculado" value={f.vinc} options={[["si", "Con cliente del sistema"], ["no", "Sin vincular"]]} />
        <TextF name="emd" title="Emisión desde" value={f.emd} type="date" />
        <TextF name="emh" title="Emisión hasta" value={f.emh} type="date" />
        <TextF name="vd" title="Vencimiento desde" value={f.vd} type="date" />
        <TextF name="vh" title="Vencimiento hasta" value={f.vh} type="date" />
      </FilterPanel>

      {error ? <ErrorBox message={error.message} /> : rows.length === 0 ? <p className="text-sm text-muted">No hay presupuestos con esos filtros.</p> : (
        <TableShell id="tabla-presupuestos">
          <thead><tr className="border-b border-line">
            {COLS.map((c) => <th key={c.key} data-col={c.key} className={`${th} whitespace-nowrap ${c.right ? "text-right" : ""}`}>{c.label}</th>)}
          </tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={String(r.id)} className="border-b border-line last:border-0">
              {COLS.map((c) => <td key={c.key} data-col={c.key} className={`${td} whitespace-nowrap ${c.right ? "text-right" : ""}`}>{c.cell(r)}</td>)}
            </tr>))}</tbody>
        </TableShell>
      )}
      <Pagination page={page} total={count ?? 0} params={Object.fromEntries(FIELDS.map((k) => [k, f[k]]))} />
    </div>
  );
}
