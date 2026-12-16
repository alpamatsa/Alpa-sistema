import Link from "next/link";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import type { PickerColumn } from "@/shared/ui/column-picker";
import { FilterPanel, SelectF, TextF } from "@/shared/ui/filter-kit";
import { ErrorBox, ListHeader, PAGE_SIZE, Pagination, TableShell, cleanQuery, pageFrom, td, th } from "@/shared/ui/list-kit";

type Row = Record<string, string | number | boolean | null>;
const FIELDS = ["q", "cat", "sub", "medio", "estado", "fd", "fh", "min", "max", "moneda"] as const;
type Filters = Record<(typeof FIELDS)[number], string>;
const STATUS: Record<string, string> = { paid: "Pagado", pending: "Pendiente" };
const ars = (v: unknown) => `$ ${Number(v ?? 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (d: unknown) => (typeof d === "string" && d ? d.split("-").reverse().join("/") : "—");
const dash = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const clip = (v: unknown) => <div className="max-w-sm truncate" title={String(v ?? "")}>{dash(v)}</div>;

const COLS: (PickerColumn & { right?: boolean; cell: (r: Row) => React.ReactNode })[] = [
  { key: "fecha", label: "Fecha", cell: (r) => <Link href={`/gastos/${r.id}`} className="text-brand-fg hover:underline">{date(r.expense_date)}</Link> },
  { key: "estado", label: "Estado", cell: (r) => <span className={`chip ${r.status === "pending" ? "!bg-amber-500/15 !text-amber-700 dark:!text-amber-300" : ""}`}>{STATUS[String(r.status)] ?? String(r.status)}</span> },
  { key: "categoria", label: "Categoría", cell: (r) => dash(r.category_name) },
  { key: "subcategoria", label: "Subcategoría", cell: (r) => dash(r.subcategory) },
  { key: "descripcion", label: "Descripción", cell: (r) => clip(r.description) },
  { key: "medio", label: "Medio de pago", cell: (r) => dash(r.payment_method_name) },
  { key: "monto", label: "Monto", right: true, cell: (r) => <>{ars(r.amount)}{!r.currency_confirmed && "*"}</> },
  { key: "id", label: "Id Contagram", hidden: true, cell: (r) => <span className="font-mono text-xs">{dash(r.number)}</span> },
  { key: "moneda", label: "Moneda", hidden: true, cell: (r) => <>{String(r.currency_code)}{!r.currency_confirmed && " (sin confirmar)"}</> },
  { key: "alta", label: "Fecha de alta", hidden: true, cell: (r) => date(String(r.created_at ?? "").slice(0, 10)) },
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyFilters(query: any, f: Filters) {
  if (f.q) query = query.or(`description.ilike.%${f.q}%,subcategory.ilike.%${f.q}%`);
  if (f.cat) query = query.eq("category_name", f.cat);
  if (f.sub) query = query.ilike("subcategory", `%${f.sub}%`);
  if (f.medio) query = query.eq("payment_method_name", f.medio);
  if (f.estado) query = query.eq("status", f.estado);
  if (isDate(f.fd)) query = query.gte("expense_date", f.fd);
  if (isDate(f.fh)) query = query.lte("expense_date", f.fh);
  if (/^\d+([.,]\d+)?$/.test(f.min)) query = query.gte("amount", Number(f.min.replace(",", ".")));
  if (/^\d+([.,]\d+)?$/.test(f.max)) query = query.lte("amount", Number(f.max.replace(",", ".")));
  if (f.moneda === "no") query = query.eq("currency_confirmed", false);
  return query;
}

export default async function GastosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const f = Object.fromEntries(FIELDS.map((k) => [k, cleanQuery(sp[k])])) as Filters;
  if (!STATUS[f.estado]) f.estado = "";
  if (f.moneda !== "no") f.moneda = "";
  const page = pageFrom(sp.page);
  const from = (page - 1) * PAGE_SIZE;
  const active = FIELDS.some((k) => f[k]);
  const supabase = await createClient();
  const canCreate = (await getMyPermissions()).has("expenses.create");

  async function everything() {
    const rows: Row[] = [];
    for (let i = 0; i < 30; i++) {
      const { data, error } = await applyFilters(supabase.from("v_expense_list").select("amount,category_name").order("expense_date").order("id").range(i * 1000, i * 1000 + 999), f);
      if (error) return null;
      rows.push(...((data ?? []) as Row[]));
      if ((data ?? []).length < 1000) break;
    }
    return rows;
  }
  const [{ data, count, error }, all, { data: cats }, { data: methods }] = await Promise.all([
    applyFilters(supabase.from("v_expense_list").select("*", { count: "exact" }).order("expense_date", { ascending: false }).order("number", { ascending: false }).range(from, from + PAGE_SIZE - 1), f),
    everything(),
    supabase.from("expense_categories").select("name").order("name"),
    supabase.from("payment_methods").select("name").order("name"),
  ]);
  const rows = (data ?? []) as Row[];
  const byCat = new Map<string, number>();
  let total = 0;
  for (const r of all ?? []) { const a = Number(r.amount ?? 0); total += a; byCat.set(String(r.category_name), (byCat.get(String(r.category_name)) ?? 0) + a); }
  const top = [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const n = all?.length ?? 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
      <ListHeader title="Gastos" total={error ? null : count ?? 0}
        subtitle="Gastos importados de Contagram (listado del 16-12-2026). Tocá la fecha para ver o editar un gasto. Los montos figuran en pesos; el asterisco marca los de medios en dólares, con moneda sin confirmar. Los sueldos y gastos de empleados solo los ve quien tenga permiso." />
        {canCreate && <Link href="/gastos/nuevo" className="btn-primary">Nuevo gasto</Link>}
      </div>

      <div className="glass grid grid-cols-3 divide-line rounded-2xl sm:divide-x">
        {([["Cantidad de gastos", String(n), ""], ["Total", ars(total), "text-brand-fg"], ["Promedio", ars(n ? total / n : 0), ""]] as const).map(([k, v, c]) => (
          <div key={k} className="px-4 py-3.5 text-center"><div className="text-xs text-muted">{k}</div><div className={`mt-1 text-lg font-semibold ${c}`}>{v}</div></div>
        ))}
      </div>
      {top.length > 0 && (
        <div className="flex flex-wrap gap-2 text-xs text-muted">
          <span className="py-1">Mayores categorías:</span>
          {top.map(([k, v]) => <span key={k} className="chip">{k} · {ars(v)}</span>)}
        </div>
      )}

      <FilterPanel active={active} tableId="tabla-gastos" columns={COLS.map(({ key, label, hidden }) => ({ key, label, hidden }))}>
        <TextF name="q" title="Búsqueda en descripción" value={f.q} placeholder="Contiene…" />
        <SelectF name="cat" title="Categoría" value={f.cat} options={(cats ?? []).map((c) => c.name as string)} />
        <TextF name="sub" title="Subcategoría" value={f.sub} placeholder="Contiene…" />
        <SelectF name="medio" title="Medio de pago" value={f.medio} options={(methods ?? []).map((c) => c.name as string)} />
        <SelectF name="estado" title="Estado" value={f.estado} options={Object.entries(STATUS)} />
        <TextF name="fd" title="Fecha desde" value={f.fd} type="date" />
        <TextF name="fh" title="Fecha hasta" value={f.fh} type="date" />
        <TextF name="min" title="Monto mínimo" value={f.min} placeholder="0" />
        <TextF name="max" title="Monto máximo" value={f.max} placeholder="0" />
        <SelectF name="moneda" title="Moneda" value={f.moneda} options={[["no", "Sin confirmar"]]} all="Todas" />
      </FilterPanel>

      {error ? <ErrorBox message={error.message} /> : rows.length === 0 ? <p className="text-sm text-muted">No hay gastos con esos filtros.</p> : (
        <TableShell id="tabla-gastos">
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
