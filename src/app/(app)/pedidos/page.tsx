import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader, PAGE_SIZE, Pagination, SearchBox, TableShell, cleanQuery, pageFrom, td, th } from "@/shared/ui/list-kit";

const FILTROS: Record<string, string> = { deuda: "Con deuda", saldados: "Saldados", confirmar: "Pagos a confirmar" };
const usd = (v: number | string | null) =>
  v === null ? "—" : `US$ ${Number(v).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (d: string | null) => (d ? d.split("-").reverse().join("/") : "—");

export default async function PedidosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = cleanQuery(sp.q);
  const page = pageFrom(sp.page);
  const filtro = typeof sp.f === "string" && FILTROS[sp.f] ? sp.f : "";
  const from = (page - 1) * PAGE_SIZE;
  const supabase = await createClient();

  let query = supabase.from("v_purchase_order_list")
    .select("id,order_date,status,currency_code,external_ref,amount_total,requested_by_text,notes,supplier_name,paid_amount,payments_count,payments_to_confirm,balance,items_text", { count: "exact" })
    .order("order_date", { ascending: false, nullsFirst: false }).order("id").range(from, from + PAGE_SIZE - 1);
  if (q) query = query.or(`supplier_name.ilike.%${q}%,external_ref.ilike.%${q}%,notes.ilike.%${q}%,items_text.ilike.%${q}%`);
  if (filtro === "deuda") query = query.gt("balance", 0.5);
  if (filtro === "saldados") query = query.lte("balance", 0.5);
  if (filtro === "confirmar") query = query.gt("payments_to_confirm", 0);

  const [{ data, count, error }, { data: tot }] = await Promise.all([
    query,
    supabase.from("v_purchase_order_list").select("amount_total,paid_amount,balance"),
  ]);
  const rows = data ?? [];
  const sum = (k: "amount_total" | "paid_amount") => (tot ?? []).reduce((a, r) => a + Number(r[k] ?? 0), 0);
  const deuda = (tot ?? []).reduce((a, r) => a + (Number(r.balance ?? 0) > 0.5 ? Number(r.balance) : 0), 0);

  return (
    <div className="space-y-5">
      <ListHeader title="Pedidos a proveedores" total={error ? null : count ?? 0}
        subtitle="Pedidos a Kocmat importados de la planilla compartida, en dólares. Solo lectura. Los datos faltantes (fechas, tipo de cambio) están a confirmar." />
      <div className="grid gap-3 sm:grid-cols-3">
        {[["Pedido total", usd(sum("amount_total"))], ["Pagado", usd(sum("paid_amount"))], ["Deuda pendiente", usd(deuda)]].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-line bg-surface p-4">
            <div className="text-xs text-muted">{k}</div><div className="mt-1 text-lg font-semibold">{v}</div>
          </div>))}
      </div>
      <SearchBox q={q} placeholder="Buscar por número, producto, color o notas…" extra={
        <select name="f" defaultValue={filtro} aria-label="Filtro" className="rounded-md border border-line bg-bg px-2 py-2 text-sm">
          <option value="">Todos</option>
          {Object.entries(FILTROS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>} />
      {error ? <ErrorBox message={error.message} /> : rows.length === 0 ? <p className="text-sm text-muted">No hay resultados.</p> : (
        <TableShell>
          <thead><tr className="border-b border-line">
            <th className={th}>Fecha</th><th className={th}>Nº Kocmat</th><th className={th}>Pidió</th><th className={th}>Detalle</th>
            <th className={`${th} text-right`}>Monto</th><th className={`${th} text-right`}>Pagado</th><th className={`${th} text-right`}>Saldo</th>
          </tr></thead>
          <tbody>{rows.map((r) => {
            const saldo = r.balance as number | null;
            return (
              <tr key={r.id as string} className="border-b border-line last:border-0">
                <td className={`${td} whitespace-nowrap`}>{date(r.order_date as string | null)}</td>
                <td className={`${td} whitespace-nowrap`}>{r.external_ref ?? "—"}</td>
                <td className={td}>{r.requested_by_text ?? "—"}</td>
                <td className={`${td} max-w-sm`}>
                  <div className="truncate" title={(r.items_text as string | null) ?? ""}>{r.items_text ?? "—"}</div>
                  {Number(r.payments_to_confirm) > 0 && <div className="text-xs text-muted">{String(r.payments_to_confirm)} pago(s) con fecha o cambio a confirmar</div>}
                </td>
                <td className={`${td} whitespace-nowrap text-right`}>{usd(r.amount_total as number | null)}</td>
                <td className={`${td} whitespace-nowrap text-right`}>{usd(r.paid_amount as number)}</td>
                <td className={`${td} whitespace-nowrap text-right ${saldo !== null && saldo > 0.5 ? "font-semibold" : "text-muted"}`}>{usd(saldo)}</td>
              </tr>);
          })}</tbody>
        </TableShell>
      )}
      <Pagination page={page} total={count ?? 0} params={{ q, f: filtro }} />
    </div>
  );
}
