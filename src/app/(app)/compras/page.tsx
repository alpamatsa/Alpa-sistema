import Link from "next/link";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ExportPanel } from "@/shared/ui/export-panel";
import { ColumnPicker, type PickerColumn } from "@/shared/ui/column-picker";
import { ErrorBox, ListHeader, PAGE_SIZE, Pagination, TableShell, cleanQuery, pageFrom, td, th } from "@/shared/ui/list-kit";

type Row = Record<string, string | number | boolean | null>;
const FIELDS = ["q", "id", "prov", "cat", "tipo", "nro", "estado", "medio", "usuario", "nota", "emd", "emh", "vd", "vh"] as const;

const ars = (v: unknown) =>
  v === null || v === undefined ? "—" : `$ ${Number(v).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (d: unknown) => (typeof d === "string" && d ? d.split("-").reverse().join("/") : "—");
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const balance = (r: Row) => Math.max(Number(r.total ?? 0) - Number(r.legacy_paid ?? 0), 0);

/** Columnas de la tabla: clave, titulo, si se oculta de entrada, alineacion y como se dibuja. */
const COLS: (PickerColumn & { right?: boolean; cell: (r: Row) => React.ReactNode })[] = [
  { key: "estado", label: "Estado", cell: (r) => r.legacy_status ? <span className={`chip ${r.legacy_status === "Vencido" ? "!bg-danger/15 !text-danger" : ""}`}>{String(r.legacy_status)}</span> : "—" },
  { key: "id", label: "Id", cell: (r) => <Link href={`/compras/${r.id}`} className="font-mono text-xs text-brand hover:underline">{String(r.code)}</Link> },
  { key: "emision", label: "Emisión", cell: (r) => date(r.issue_date) },
  { key: "venc", label: "Vencimiento", cell: (r) => date(r.due_date) },
  { key: "prov", label: "Proveedor", cell: (r) => r.supplier_name },
  { key: "cat", label: "Categoría", cell: (r) => r.category_name ?? "—" },
  { key: "comp", label: "Comprobante", cell: (r) => r.is_fiscal ? `Factura ${r.invoice_type ?? ""} ${r.point_of_sale ?? ""}-${r.doc_number ?? ""}` : "Interno" },
  { key: "total", label: "Total compra", right: true, cell: (r) => <>{ars(r.total)}{!r.currency_confirmed && "*"}</> },
  { key: "pagado", label: "Pagado", right: true, cell: (r) => ars(r.legacy_paid) },
  { key: "apagar", label: "A pagar", right: true, cell: (r) => ars(balance(r)) },
  { key: "prod", label: "Productos", cell: (r) => <div className="max-w-xs truncate" title={String(r.products_text ?? "")}>{r.products_text ?? "—"}</div> },
  { key: "medio", label: "Medio de pago", hidden: true, cell: (r) => <div className="max-w-xs truncate" title={String(r.payment_method_text ?? "")}>{r.payment_method_text ?? "—"}</div> },
  { key: "usuario", label: "Usuario", hidden: true, cell: (r) => r.created_by_text ?? "—" },
  { key: "nota", label: "Nota interna", hidden: true, cell: (r) => <div className="max-w-xs truncate" title={String(r.internal_note ?? "")}>{r.internal_note ?? "—"}</div> },
  { key: "subtotal", label: "Subtotal", hidden: true, right: true, cell: (r) => ars(r.subtotal) },
  { key: "desc", label: "Descuento", hidden: true, right: true, cell: (r) => ars(r.discount) },
  { key: "neto_gravado", label: "Neto gravado", hidden: true, right: true, cell: (r) => ars(r.net_taxed) },
  { key: "neto_nogravado", label: "Neto no gravado", hidden: true, right: true, cell: (r) => ars(r.net_untaxed) },
  { key: "exento", label: "Exento", hidden: true, right: true, cell: (r) => ars(r.net_exempt) },
  { key: "iva25", label: "IVA 2,5%", hidden: true, right: true, cell: (r) => ars(r.vat_2_5) },
  { key: "iva5", label: "IVA 5%", hidden: true, right: true, cell: (r) => ars(r.vat_5) },
  { key: "iva105", label: "IVA 10,5%", hidden: true, right: true, cell: (r) => ars(r.vat_10_5) },
  { key: "iva21", label: "IVA 21%", hidden: true, right: true, cell: (r) => ars(r.vat_21) },
  { key: "iva27", label: "IVA 27%", hidden: true, right: true, cell: (r) => ars(r.vat_27) },
  { key: "percIva", label: "Percepción IVA", hidden: true, right: true, cell: (r) => ars(r.perc_vat) },
  { key: "percIibb", label: "Percepción IIBB", hidden: true, right: true, cell: (r) => ars(r.perc_iibb) },
  { key: "otros", label: "Otros impuestos", hidden: true, right: true, cell: (r) => ars(r.other_taxes) },
  { key: "moneda", label: "Moneda", hidden: true, cell: (r) => <>{r.currency_code}{!r.currency_confirmed && " (sin confirmar)"}</> },
  { key: "tc", label: "Tipo de cambio", hidden: true, right: true, cell: (r) => r.exchange_rate ?? "—" },
  { key: "svd", label: "Servicio desde", hidden: true, cell: (r) => date(r.service_from) },
  { key: "svh", label: "Servicio hasta", hidden: true, cell: (r) => date(r.service_to) },
];

type Filters = Record<(typeof FIELDS)[number], string>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyFilters(query: any, f: Filters) {
  if (f.q) query = query.or(`supplier_name.ilike.%${f.q}%,products_text.ilike.%${f.q}%,doc_number.ilike.%${f.q}%`);
  if (f.id) query = query.ilike("code", `%${f.id}%`);
  if (f.prov) query = query.ilike("supplier_name", `%${f.prov}%`);
  if (f.cat) query = query.eq("category_name", f.cat);
  if (f.tipo) query = query.eq("is_fiscal", f.tipo === "fiscal");
  if (f.nro) query = query.or(`doc_number.ilike.%${f.nro}%,invoice_type.ilike.%${f.nro}%,point_of_sale.ilike.%${f.nro}%`);
  if (f.estado) query = query.eq("legacy_status", f.estado);
  if (f.medio) query = query.ilike("payment_method_text", `%${f.medio}%`);
  if (f.usuario) query = query.eq("created_by_text", f.usuario);
  if (f.nota) query = query.ilike("internal_note", `%${f.nota}%`);
  if (isDate(f.emd)) query = query.gte("issue_date", f.emd);
  if (isDate(f.emh)) query = query.lte("issue_date", f.emh);
  if (isDate(f.vd)) query = query.gte("due_date", f.vd);
  if (isDate(f.vh)) query = query.lte("due_date", f.vh);
  return query;
}

const label = "block space-y-1.5 text-sm font-medium";
const unique = (a: (string | null)[]) => [...new Set(a.filter((x): x is string => !!x))].sort((x, y) => x.localeCompare(y, "es"));

export default async function ComprasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const canCreate = (await getMyPermissions()).has("purchases.create");
  const f = Object.fromEntries(FIELDS.map((k) => [k, cleanQuery(sp[k])])) as Filters;
  if (f.tipo !== "fiscal" && f.tipo !== "internal") f.tipo = "";
  const page = pageFrom(sp.page);
  const from = (page - 1) * PAGE_SIZE;
  const active = FIELDS.some((k) => f[k]);
  const supabase = await createClient();

  const list = applyFilters(
    supabase.from("v_purchase_document_list").select("*", { count: "exact" })
      .order("issue_date", { ascending: false, nullsFirst: false }).order("id").range(from, from + PAGE_SIZE - 1), f);

  // Totales del conjunto filtrado (se leen de a 1.000 filas, el maximo que devuelve la base)
  async function totals() {
    const rows: Row[] = [];
    for (let i = 0; i < 20; i++) {
      const { data, error } = await applyFilters(
        supabase.from("v_purchase_document_list").select("id,total,legacy_paid,legacy_status").order("id").range(i * 1000, i * 1000 + 999), f);
      if (error) return null;
      rows.push(...((data ?? []) as Row[]));
      if ((data ?? []).length < 1000) break;
    }
    return rows;
  }

  const [{ data, count, error }, all, { data: opt }] = await Promise.all([
    list, totals(),
    supabase.from("v_purchase_document_list").select("category_name,created_by_text,payment_method_text,legacy_status").limit(1000),
  ]);
  const rows = (data ?? []) as Row[];

  const sum = { n: all?.length ?? 0, pagado: 0, apagar: 0, vencido: 0, total: 0 };
  for (const r of all ?? []) {
    sum.total += Number(r.total ?? 0); sum.pagado += Number(r.legacy_paid ?? 0);
    if (r.legacy_status === "Vencido") sum.vencido += balance(r); else sum.apagar += balance(r);
  }

  const cats = unique((opt ?? []).map((o) => o.category_name as string | null));
  const users = unique((opt ?? []).map((o) => o.created_by_text as string | null));
  const states = unique((opt ?? []).map((o) => o.legacy_status as string | null));
  const methods = unique((opt ?? []).flatMap((o) => String(o.payment_method_text ?? "").split(" - ").map((x) => x.trim())));
  const params = Object.fromEntries(FIELDS.map((k) => [k, f[k]]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <ListHeader title="Compras" total={error ? null : count ?? 0}
        subtitle="Historial importado de Contagram. Tocá el Id para ver o editar el comprobante. Los importes figuran en pesos: el archivo de origen no indica la moneda original, por eso se marcan con un asterisco. Los comprobantes internos (sin factura) solo los ve quien tenga permiso." />
        {canCreate && <Link href="/compras/nueva" className="btn-primary">Nueva compra</Link>}
      </div>

      {/* Resumen del conjunto filtrado */}
      <div className="glass grid grid-cols-2 divide-line rounded-2xl sm:grid-cols-5 sm:divide-x">
        {([["Cantidad de compras", String(sum.n), ""], ["Pagado", ars(sum.pagado), "text-emerald-600 dark:text-emerald-400"], ["A pagar", ars(sum.apagar), "text-amber-600 dark:text-amber-400"],
          ["Vencido", ars(sum.vencido), "text-danger"], ["Total compras", ars(sum.total), "text-brand-fg"]] as const).map(([k, v, c]) => (
          <div key={k} className="px-4 py-3.5 text-center"><div className="text-xs text-muted">{k}</div><div className={`mt-1 text-lg font-semibold ${c}`}>{v}</div></div>
        ))}
      </div>

      {/* Filtros */}
      <div className="relative">
      <div className="absolute right-0 top-0 z-10 flex gap-2">
        <ExportPanel list="compras" dateLabel="Fecha de emisión" />
        <ColumnPicker tableId="tabla-compras" columns={COLS.map(({ key, label: l, hidden }) => ({ key, label: l, hidden }))} />
      </div>
      <details open={active}>
        <summary className="btn-primary cursor-pointer list-none">Filtros{active && " (activos)"}</summary>
        <form method="get" className="glass mt-3 rounded-2xl p-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className={label}>Búsqueda general<input name="q" defaultValue={f.q} placeholder="Proveedor, producto o número" className="field w-full font-normal" /></label>
            <label className={label}>Id<input name="id" defaultValue={f.id} placeholder="CMP-000123" className="field w-full font-normal" /></label>
            <label className={label}>Proveedor<input name="prov" defaultValue={f.prov} placeholder="Nombre" className="field w-full font-normal" /></label>
            <label className={label}>Categoría de compra
              <select name="cat" defaultValue={f.cat} className="field w-full font-normal"><option value="">Todas</option>{cats.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className={label}>Tipo y N° de factura<input name="nro" defaultValue={f.nro} placeholder="Tipo y/o número" className="field w-full font-normal" /></label>
            <label className={label}>Facturado
              <select name="tipo" defaultValue={f.tipo} className="field w-full font-normal"><option value="">Todos</option><option value="fiscal">Con factura</option><option value="internal">Sin factura (interno)</option></select></label>
            <label className={label}>Estado del pago
              <select name="estado" defaultValue={f.estado} className="field w-full font-normal"><option value="">Todos</option>{states.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className={label}>Medio de pago
              <select name="medio" defaultValue={f.medio} className="field w-full font-normal"><option value="">Todos</option>{methods.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className={label}>Usuario
              <select name="usuario" defaultValue={f.usuario} className="field w-full font-normal"><option value="">Todos</option>{users.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className={label}>Nota interna<input name="nota" defaultValue={f.nota} placeholder="Contiene…" className="field w-full font-normal" /></label>
            <label className={label}>Emisión desde<input type="date" name="emd" defaultValue={f.emd} className="field w-full font-normal" /></label>
            <label className={label}>Emisión hasta<input type="date" name="emh" defaultValue={f.emh} className="field w-full font-normal" /></label>
            <label className={label}>Vencimiento desde<input type="date" name="vd" defaultValue={f.vd} className="field w-full font-normal" /></label>
            <label className={label}>Vencimiento hasta<input type="date" name="vh" defaultValue={f.vh} className="field w-full font-normal" /></label>
          </div>
          <div className="mt-5 flex items-center justify-end gap-3">
            {active && <Link href="?" className="text-sm text-brand-fg underline">Limpiar filtros</Link>}
            <button type="submit" className="btn-primary">Buscar</button>
          </div>
        </form>
      </details>
      </div>

      {error ? <ErrorBox message={error.message} /> : rows.length === 0 ? <p className="text-sm text-muted">No hay compras con esos filtros.</p> : (
        <TableShell id="tabla-compras">
          <thead><tr className="border-b border-line">
            {COLS.map((c) => <th key={c.key} data-col={c.key} className={`${th} whitespace-nowrap ${c.right ? "text-right" : ""}`}>{c.label}</th>)}
          </tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={String(r.id)} className="border-b border-line last:border-0">
              {COLS.map((c) => <td key={c.key} data-col={c.key} className={`${td} ${c.right ? "whitespace-nowrap text-right" : "whitespace-nowrap"}`}>{c.cell(r)}</td>)}
            </tr>))}</tbody>
        </TableShell>
      )}
      <p className="text-xs text-muted">* Moneda original sin confirmar. Pagado = lo que indicaba el sistema de origen (sin fechas de pago). Los totales de arriba corresponden a todas las compras que cumplen los filtros, no solo a esta página.</p>
      <Pagination page={page} total={count ?? 0} params={params} />
    </div>
  );
}
