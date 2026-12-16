import Link from "next/link";
import { notFound } from "next/navigation";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader, PAGE_SIZE, Pagination, SearchBox, TableShell, cleanQuery, pageFrom, td, th } from "@/shared/ui/list-kit";

const qty = (n: unknown) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: 4 });

export default async function StockPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const perms = await getMyPermissions();
  if (!perms.has("stock.read")) notFound();
  const q = cleanQuery(sp.q);
  const dep = cleanQuery(sp.dep);
  const page = pageFrom(sp.page);
  const from = (page - 1) * PAGE_SIZE;
  const supabase = await createClient();
  const { data: whs } = await supabase.from("warehouses").select("id,name").eq("is_active", true).order("sort_order");
  let query = supabase.from("v_stock_balance").select("*", { count: "exact" }).order("variant_code").range(from, from + PAGE_SIZE - 1);
  if (q) query = query.or(`variant_name.ilike.%${q}%,variant_code.ilike.%${q}%`);
  if (dep) query = query.eq("warehouse_id", dep);
  const { data, count, error } = await query;
  return (
    <div className="space-y-5">
      <ListHeader title="Stock" total={error ? null : count ?? 0}
        subtitle="Saldo por producto y depósito, calculado a partir de los movimientos. Por ahora solo están cargados los productos confirmados del conteo de Escobar; el resto se suma cuando se valide con el depósito. Un producto que no aparece acá no tiene stock cargado todavía." />
      <div className="flex flex-wrap items-center gap-2">
        {perms.has("stock.create") && <Link href="/stock/nuevo" className="btn-primary">Nuevo movimiento</Link>}
        <Link href="/stock/movimientos" className="btn-ghost">Ver movimientos</Link>
      </div>
      <SearchBox q={q} placeholder="Buscar por nombre o código" extra={
        <select name="dep" defaultValue={dep} aria-label="Depósito" className="field">
          <option value="">Todos los depósitos</option>
          {(whs ?? []).map((w) => <option key={w.id as string} value={w.id as string}>{w.name as string}</option>)}
        </select>} />
      {error ? <ErrorBox message={error.message} /> : (
        <TableShell>
          <thead><tr><th className={th}>Código</th><th className={th}>Producto</th><th className={th}>Depósito</th><th className={`${th} text-right`}>Saldo</th><th className={th}>Unidad</th><th className={th}>Último movimiento</th></tr></thead>
          <tbody>{(data ?? []).map((r) => (
            <tr key={`${r.variant_id}-${r.warehouse_id}`} className="border-t border-line">
              <td className={`${td} font-mono text-xs`}>{r.variant_code as string}</td>
              <td className={td}><Link href={`/productos/${r.variant_id}`} className="font-medium text-brand hover:underline">{r.variant_name as string}</Link></td>
              <td className={td}>{r.warehouse_name as string}</td>
              <td className={`${td} text-right font-medium ${Number(r.quantity) < 0 ? "text-danger" : ""}`}>{qty(r.quantity)}</td>
              <td className={td}>{r.unit_code as string}</td>
              <td className={td}>{typeof r.last_movement === "string" ? r.last_movement.split("-").reverse().join("/") : "—"}</td>
            </tr>))}
            {(data ?? []).length === 0 && <tr><td colSpan={6} className={`${td} text-muted`}>No hay saldos para este filtro.</td></tr>}
          </tbody>
        </TableShell>
      )}
      <Pagination page={page} total={count ?? 0} params={{ q, dep }} />
    </div>
  );
}
