import Link from "next/link";
import { notFound } from "next/navigation";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader, PAGE_SIZE, Pagination, TableShell, pageFrom, td, th } from "@/shared/ui/list-kit";

const TYPE: Record<string, string> = { opening: "Saldo inicial", in: "Entrada", out: "Salida", adjustment: "Ajuste" };
const qty = (n: unknown) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: 4 });

export default async function MovimientosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  if (!(await getMyPermissions()).has("stock.read")) notFound();
  const page = pageFrom(sp.page);
  const from = (page - 1) * PAGE_SIZE;
  const supabase = await createClient();
  const { data, count, error } = await supabase.from("stock_movements")
    .select("id,movement_date,movement_type,quantity,notes,created_at,presentation_qty,product_presentations(name),warehouses(name),product_variants(code,name)", { count: "exact" })
    .order("movement_date", { ascending: false }).order("created_at", { ascending: false }).range(from, from + PAGE_SIZE - 1);
  return (
    <div className="space-y-5">
      <ListHeader title="Movimientos de stock" total={error ? null : count ?? 0} subtitle="Cada entrada, salida o ajuste queda registrado y no se borra: si algo se cargó mal, se corrige con otro movimiento." />
      <Link href="/stock" className="btn-ghost inline-flex">Volver al stock</Link>
      {error ? <ErrorBox message={error.message} /> : (
        <TableShell>
          <thead><tr><th className={th}>Fecha</th><th className={th}>Tipo</th><th className={th}>Producto</th><th className={th}>Depósito</th><th className={`${th} text-right`}>Cantidad</th><th className={th}>Nota</th></tr></thead>
          <tbody>{(data ?? []).map((m) => {
            const v = m.product_variants as unknown as { code: string; name: string } | null;
            const pr = m.product_presentations as unknown as { name: string } | null;
            const w = m.warehouses as unknown as { name: string } | null;
            return (
              <tr key={m.id as string} className="border-t border-line">
                <td className={td}>{(m.movement_date as string).split("-").reverse().join("/")}</td>
                <td className={td}>{TYPE[m.movement_type as string] ?? (m.movement_type as string)}</td>
                <td className={td}><span className="font-mono text-xs">{v?.code}</span> {v?.name}</td>
                <td className={td}>{w?.name}</td>
                <td className={`${td} text-right font-medium`}>{qty(m.quantity)}{pr && m.presentation_qty != null && <span className="block text-xs font-normal text-muted">{qty(m.presentation_qty)} × {pr.name.toLowerCase()}</span>}</td>
                <td className={`${td} max-w-md text-muted`}>{(m.notes as string) ?? ""}</td>
              </tr>);
          })}</tbody>
        </TableShell>
      )}
      <Pagination page={page} total={count ?? 0} params={{}} />
    </div>
  );
}
