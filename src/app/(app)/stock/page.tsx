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
  const conStock = cleanQuery(sp.con) === "1";
  const page = pageFrom(sp.page);
  const from = (page - 1) * PAGE_SIZE;
  const supabase = await createClient();
  const { data: whs } = await supabase.from("warehouses").select("id,name").eq("is_active", true).order("sort_order");
  const dep = (whs ?? []).some((w) => w.id === cleanQuery(sp.dep)) ? cleanQuery(sp.dep) : ((whs ?? [])[0]?.id as string | undefined) ?? "";
  let query = supabase.from("v_stock_overview").select("*", { count: "exact" }).order("variant_code").range(from, from + PAGE_SIZE - 1);
  if (q) query = query.or(`variant_name.ilike.%${q}%,variant_code.ilike.%${q}%`);
  if (dep) query = query.eq("warehouse_id", dep);
  if (conStock) query = query.neq("quantity", 0);
  const { data, count, error } = await query;
  return (
    <div className="space-y-5">
      <ListHeader title="Stock" total={error ? null : count ?? 0}
        subtitle="Saldo por producto y depósito, calculado a partir de los movimientos. Están todos los productos: los que todavía no tienen stock cargado figuran en 0 hasta que se valide con el depósito. Usá “Cargar” para sumar stock a un producto." />
      <div className="flex flex-wrap items-center gap-2">
        {perms.has("stock.create") && <Link href="/stock/nuevo" className="btn-primary">Nuevo movimiento</Link>}
        <Link href="/stock/movimientos" className="btn-ghost">Ver movimientos</Link>
      </div>
      <SearchBox q={q} placeholder="Buscar por nombre o código" extra={
        <select name="dep" defaultValue={dep} aria-label="Depósito" className="field">
                    {(whs ?? []).map((w) => <option key={w.id as string} value={w.id as string}>{w.name as string}</option>)}
        </select>} />
      <p className="text-sm"><Link href={`?${new URLSearchParams({ q, dep, ...(conStock ? {} : { con: "1" }) }).toString()}`} className="text-brand-fg underline">{conStock ? "Ver también los productos sin stock" : "Ver solo los productos con stock"}</Link></p>
      {error ? <ErrorBox message={error.message} /> : (
        <TableShell>
          <thead><tr><th className={th}>Código</th><th className={th}>Producto</th><th className={th}>Depósito</th><th className={`${th} text-right`}>Saldo</th><th className={th}>Unidad</th><th className={th}>Último movimiento</th>{perms.has("stock.create") && <th className={th}><span className="sr-only">Acción</span></th>}</tr></thead>
          <tbody>{(data ?? []).map((r) => (
            <tr key={`${r.variant_id}-${r.warehouse_id}`} className="border-t border-line">
              <td className={`${td} font-mono text-xs`}>{r.variant_code as string}</td>
              <td className={td}><Link href={`/productos/${r.variant_id}`} className="font-medium text-brand hover:underline">{r.variant_name as string}</Link></td>
              <td className={td}>{r.warehouse_name as string}</td>
              <td className={`${td} text-right font-medium ${Number(r.quantity) < 0 ? "text-danger" : ""}`}>{qty(r.quantity)}</td>
              <td className={td}>{r.unit_code as string}</td>
              <td className={td}>{typeof r.last_movement === "string" ? r.last_movement.split("-").reverse().join("/") : "—"}</td>
              {perms.has("stock.create") && <td className={td}><Link href={`/stock/nuevo?codigo=${encodeURIComponent(r.variant_code as string)}&dep=${r.warehouse_id}`} className="text-brand-fg hover:underline">Cargar</Link></td>}
            </tr>))}
            {(data ?? []).length === 0 && <tr><td colSpan={7} className={`${td} text-muted`}>No hay saldos para este filtro.</td></tr>}
          </tbody>
        </TableShell>
      )}
      <Pagination page={page} total={count ?? 0} params={{ q, dep, con: conStock ? "1" : "" }} />
    </div>
  );
}
