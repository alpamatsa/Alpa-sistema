import Link from "next/link";
import { notFound } from "next/navigation";
import { createMovementAction } from "@/modules/stock/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";

const inp = "field w-full font-normal";

export default async function NuevoMovimiento({ searchParams }: { searchParams: Promise<{ err?: string; codigo?: string; dep?: string }> }) {
  const { err, codigo, dep } = await searchParams;
  const perms = await getMyPermissions();
  if (!(perms.has("stock.create") || perms.has("stock.adjust"))) notFound();
  const supabase = await createClient();
  const { data: whs } = await supabase.from("warehouses").select("id,name").eq("is_active", true).order("sort_order");
  const { data: prs } = await supabase.from("product_presentations").select("name");
  const presNames = [...new Set((prs ?? []).map((x) => x.name as string))].sort();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/stock" className="text-sm text-muted hover:underline">Stock</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Nuevo movimiento</h1>
        <p className="max-w-2xl text-sm text-muted">Registrá una entrada, una salida o un ajuste. Queda guardado con tu usuario y no se puede borrar.</p>
        {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      </header>
      <form action={createMovementAction} className="glass grid gap-4 rounded-2xl p-5 sm:grid-cols-2">
        <label className="space-y-1.5 text-sm font-medium">Tipo
          <select name="type" className={inp} defaultValue="in">
            <option value="in">Entrada (suma)</option><option value="out">Salida (resta)</option>
            {perms.has("stock.adjust") && <option value="adjustment">Ajuste (cantidad con signo: + suma, − resta)</option>}
          </select></label>
        <label className="space-y-1.5 text-sm font-medium">Depósito
          <select name="warehouse" defaultValue={dep} className={inp}>{(whs ?? []).map((w) => <option key={w.id as string} value={w.id as string}>{w.name as string}</option>)}</select></label>
        <label className="space-y-1.5 text-sm font-medium">Código del producto<input name="code" defaultValue={codigo} placeholder="Ej: 2024-1002" className={inp} /></label>
        <label className="space-y-1.5 text-sm font-medium">Cantidad<input name="quantity" inputMode="decimal" className={inp} /></label>
        <label className="space-y-1.5 text-sm font-medium">Cantidad expresada en
          <select name="presentation" defaultValue="" className={inp}>
            <option value="">La unidad de stock del producto (m², ml, un)</option>
            {presNames.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <span className="block text-xs font-normal text-muted">Si elegís cajas, tablas o barras, el sistema lo pasa solo a m² o ml con la equivalencia del producto.</span></label>
        <label className="space-y-1.5 text-sm font-medium">Fecha<input type="date" name="date" defaultValue={today} className={inp} /></label>
        <label className="space-y-1.5 text-sm font-medium">Nota<input name="notes" className={inp} /></label>
        <label className="flex items-start gap-2 rounded-xl border border-line p-3 text-sm sm:col-span-2"><input type="checkbox" name="confirm" className="mt-0.5 h-4 w-4" />Confirmo que los datos del movimiento son correctos</label>
        <div className="flex justify-end gap-3 sm:col-span-2"><Link href="/stock" className="btn-ghost">Cancelar</Link><button type="submit" className="btn-primary">Registrar</button></div>
      </form>
    </div>
  );
}
