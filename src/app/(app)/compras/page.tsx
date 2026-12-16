import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader, PAGE_SIZE, Pagination, SearchBox, TableShell, cleanQuery, pageFrom, td, th } from "@/shared/ui/list-kit";

const KIND: Record<string, string> = { fiscal: "Con factura", internal: "Interno (sin factura)" };
const money = (v: number | string | null, cur: string) =>
  v === null ? "—" : `${cur === "USD" ? "US$" : "$"} ${Number(v).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");

export default async function ComprasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = cleanQuery(sp.q);
  const page = pageFrom(sp.page);
  const tipo = typeof sp.tipo === "string" && KIND[sp.tipo] ? sp.tipo : "";
  const from = (page - 1) * PAGE_SIZE;

  const supabase = await createClient();
  let query = supabase.from("v_purchase_document_list")
    .select("id,issue_date,doc_kind,is_fiscal,invoice_type,point_of_sale,doc_number,currency_code,currency_confirmed,total,legacy_paid,legacy_status,payment_method_text,products_text,supplier_name,supplier_code,category_name", { count: "exact" })
    .order("issue_date", { ascending: false }).order("id").range(from, from + PAGE_SIZE - 1);
  if (q) query = query.or(`supplier_name.ilike.%${q}%,products_text.ilike.%${q}%,doc_number.ilike.%${q}%`);
  if (tipo) query = query.eq("is_fiscal", tipo === "fiscal");
  const { data, count, error } = await query;
  const rows = data ?? [];

  return (
    <div className="space-y-5">
      <ListHeader title="Compras" total={error ? null : count ?? 0}
        subtitle="Historial importado de Contagram, solo lectura. Los importes figuran en pesos: el archivo de origen no indica la moneda original (dólares u otra), por eso se marcan con un asterisco. Los comprobantes internos (sin factura) solo los ve quien tenga permiso." />
      <SearchBox q={q} placeholder="Buscar por proveedor, producto o número…" extra={
        <select name="tipo" defaultValue={tipo} aria-label="Tipo" className="rounded-md border border-line bg-bg px-2 py-2 text-sm">
          <option value="">Todos</option>
          {Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>} />
      {error ? <ErrorBox message={error.message} /> : rows.length === 0 ? <p className="text-sm text-muted">No hay resultados.</p> : (
        <TableShell>
          <thead><tr className="border-b border-line">
            <th className={th}>Fecha</th><th className={th}>Proveedor</th><th className={th}>Comprobante</th>
            <th className={`${th} text-right`}>Total</th><th className={`${th} text-right`}>Pagado</th><th className={th}>Estado</th>
            <th className={th}>Productos</th>
          </tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id as string} className="border-b border-line last:border-0">
              <td className={`${td} whitespace-nowrap`}>{date(r.issue_date as string)}</td>
              <td className={td}>{r.supplier_name}<div className="text-xs text-muted">{r.category_name ?? ""}</div></td>
              <td className={`${td} whitespace-nowrap`}>
                {r.is_fiscal ? `Factura ${r.invoice_type ?? ""} ${r.point_of_sale ?? ""}-${r.doc_number ?? ""}` : "Interno"}
              </td>
              <td className={`${td} whitespace-nowrap text-right`}>{money(r.total as number, r.currency_code as string)}{!r.currency_confirmed && "*"}</td>
              <td className={`${td} whitespace-nowrap text-right`}>{money(r.legacy_paid as number | null, r.currency_code as string)}</td>
              <td className={td}>{r.legacy_status ?? "—"}</td>
              <td className={`${td} max-w-xs truncate`} title={(r.products_text as string | null) ?? ""}>{r.products_text ?? "—"}</td>
            </tr>))}</tbody>
        </TableShell>
      )}
      <p className="text-xs text-muted">* Moneda original sin confirmar. Pagado = lo que indicaba el sistema de origen (sin fechas de pago).</p>
      <Pagination page={page} total={count ?? 0} params={{ q, tipo }} />
    </div>
  );
}
