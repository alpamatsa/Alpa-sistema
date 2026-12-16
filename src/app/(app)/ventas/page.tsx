import Link from "next/link";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { FilterPanel, SelectF, TextF } from "@/shared/ui/filter-kit";
import type { PickerColumn } from "@/shared/ui/column-picker";
import { ErrorBox, ListHeader, PAGE_SIZE, Pagination, TableShell, cleanQuery, pageFrom, td, th } from "@/shared/ui/list-kit";

type Row = Record<string, string | number | boolean | null>;
const FIELDS = ["q", "num", "cli", "vinc", "fd", "fh"] as const;
type Filters = Record<(typeof FIELDS)[number], string>;
const ars = (v: unknown) => `$ ${Number(v ?? 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (d: unknown) => (typeof d === "string" && d ? d.split("-").reverse().join("/") : "—");
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

const COLS: (PickerColumn & { right?: boolean; cell: (r: Row) => React.ReactNode })[] = [
  { key: "numero", label: "N° de venta", cell: (r) => <Link href={`/ventas/${r.id}`} className="font-mono text-xs text-brand hover:underline">{String(r.number).padStart(8, "0")}</Link> },
  { key: "fecha", label: "Fecha", cell: (r) => date(r.sale_date) },
  { key: "comprobante", label: "Comprobante", hidden: true, cell: (r) => String(r.voucher_type) },
  { key: "cliente", label: "Cliente", cell: (r) => <>{r.customer_name ?? "—"}{!r.customer_id && <span className="ml-2 text-xs text-muted">sin vincular</span>}</> },
  { key: "codcli", label: "Código de cliente", hidden: true, cell: (r) => String(r.customer_code ?? "—") },
  { key: "lineas", label: "Renglones", right: true, cell: (r) => String(r.line_count) },
  { key: "neto", label: "Neto", right: true, cell: (r) => ars(r.net_total) },
  { key: "total", label: "Total con IVA", right: true, cell: (r) => ars(r.total) },
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyFilters(query: any, f: Filters) {
  if (f.q) query = query.ilike("customer_name", `%${f.q}%`);
  if (/^\d+$/.test(f.num)) query = query.eq("number", Number(f.num));
  if (f.cli) query = query.ilike("customer_name", `%${f.cli}%`);
  if (f.vinc === "si") query = query.not("customer_id", "is", null);
  if (f.vinc === "no") query = query.is("customer_id", null);
  if (isDate(f.fd)) query = query.gte("sale_date", f.fd);
  if (isDate(f.fh)) query = query.lte("sale_date", f.fh);
  return query;
}

export default async function VentasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const canCreate = (await getMyPermissions()).has("sales.create");
  const f = Object.fromEntries(FIELDS.map((k) => [k, cleanQuery(sp[k])])) as Filters;
  if (f.vinc !== "si" && f.vinc !== "no") f.vinc = "";
  const page = pageFrom(sp.page);
  const from = (page - 1) * PAGE_SIZE;
  const active = FIELDS.some((k) => f[k]);
  const supabase = await createClient();

  const [{ data, count, error }, all] = await Promise.all([
    applyFilters(supabase.from("v_sale_list").select("*", { count: "exact" }).order("sale_date", { ascending: false }).order("number", { ascending: false }).range(from, from + PAGE_SIZE - 1), f),
    (async () => {
      const rows: Row[] = [];
      for (let i = 0; i < 30; i++) {
        const { data: d, error: e } = await applyFilters(supabase.from("v_sale_list").select("number,net_total,total").order("number").range(i * 1000, i * 1000 + 999), f);
        if (e) return null;
        rows.push(...((d ?? []) as Row[]));
        if ((d ?? []).length < 1000) break;
      }
      return rows;
    })(),
  ]);
  const rows = (data ?? []) as Row[];
  const sum = { n: all?.length ?? 0, net: 0, total: 0 };
  for (const r of all ?? []) { sum.net += Number(r.net_total ?? 0); sum.total += Number(r.total ?? 0); }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <ListHeader title="Ventas" total={error ? null : count ?? 0}
        subtitle="Ventas de 2026 importadas de Contagram (informe del 16-12-2026, Id 855 a 1103) más las nuevas, que numeran desde 100001. Las anteriores a 2026 todavía no están cargadas. Importes en pesos." />
        {canCreate && <Link href="/ventas/nueva" className="btn-primary">Nueva venta</Link>}
      </div>

      <div className="glass grid grid-cols-3 divide-line rounded-2xl sm:divide-x">
        {([["Cantidad de ventas", String(sum.n), ""], ["Neto", ars(sum.net), ""], ["Total con IVA", ars(sum.total), "text-brand-fg"]] as const).map(([k, v, c]) => (
          <div key={k} className="px-4 py-3.5 text-center"><div className="text-xs text-muted">{k}</div><div className={`mt-1 text-lg font-semibold ${c}`}>{v}</div></div>
        ))}
      </div>

      <FilterPanel exportList="ventas" active={active} tableId="tabla-ventas" columns={COLS.map(({ key, label, hidden }) => ({ key, label, hidden }))}>
        <TextF name="num" title="N° de venta" value={f.num} placeholder="1103" />
        <TextF name="cli" title="Cliente" value={f.cli} placeholder="Nombre" />
        <SelectF name="vinc" title="Cliente vinculado" value={f.vinc} options={[["si", "Con cliente del sistema"], ["no", "Sin vincular"]]} />
        <TextF name="fd" title="Fecha desde" value={f.fd} type="date" />
        <TextF name="fh" title="Fecha hasta" value={f.fh} type="date" />
      </FilterPanel>

      {error ? <ErrorBox message={error.message} /> : rows.length === 0 ? <p className="text-sm text-muted">No hay ventas con esos filtros.</p> : (
        <TableShell id="tabla-ventas">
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
