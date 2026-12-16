import Link from "next/link";
import { notFound } from "next/navigation";
import { createPlanAction } from "@/modules/logistics/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader, TableShell, td, th } from "@/shared/ui/list-kit";

const STATUS: Record<string, string> = { EN_CARGA: "En carga", CONFIRMADA: "Confirmada", PLANIFICADA: "Planificada", APROBADA: "Aprobada", CERRADA: "Cerrada", CANCELADA: "Cancelada" };

export default async function PlanificacionesPage({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const { err } = await searchParams;
  const perms = await getMyPermissions();
  if (!perms.has("logistics.read")) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.from("shipment_plans").select("id,number,name,status,ship_date,created_at").is("deleted_at", null).order("number", { ascending: false }).limit(100);
  const ids = (data ?? []).map((p) => p.id as string);
  const { data: ords } = ids.length ? await supabase.from("shipment_orders").select("plan_id,total_weight_kg,status").in("plan_id", ids).neq("status", "CANCELADO") : { data: [] };
  const agg = new Map<string, { n: number; kg: number }>();
  for (const o of ords ?? []) { const a = agg.get(o.plan_id as string) ?? { n: 0, kg: 0 }; a.n++; a.kg += Number(o.total_weight_kg ?? 0); agg.set(o.plan_id as string, a); }
  return (
    <div className="space-y-5">
      <header><Link href="/logistica" className="text-sm text-muted hover:underline">Logística</Link></header>
      <ListHeader title="Planificaciones de envío" total={error ? null : (data ?? []).length}
        subtitle="Cada planificación junta los pedidos que se coordinan para un mismo envío. Agregás ventas y el sistema calcula las unidades, el largo y el peso." />
      <p className="flex flex-wrap gap-4 text-sm text-muted">
        Ajustes:
        <Link href="/logistica/materiales" className="text-brand-fg underline">Materiales (peso y largo)</Link>
        <Link href="/logistica/conexion" className="text-brand-fg underline">Conexión con el Apps Script</Link>
      </p>
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      {perms.has("logistics.create") && (
        <form action={createPlanAction} className="glass flex flex-wrap items-end gap-3 rounded-2xl p-4">
          <label className="space-y-1.5 text-sm font-medium">Nombre<input name="name" required maxLength={120} placeholder="Ej.: Envíos semana 21/12" className="field w-72 font-normal" /></label>
          <label className="space-y-1.5 text-sm font-medium">Fecha de envío<input name="ship_date" type="date" className="field font-normal" /></label>
          <button type="submit" className="btn-primary">Nueva planificación</button>
        </form>
      )}
      {error ? <ErrorBox message={error.message} /> : (
        <TableShell>
          <thead><tr><th className={th}>Nº</th><th className={th}>Nombre</th><th className={th}>Estado</th><th className={th}>Fecha de envío</th><th className={`${th} text-right`}>Pedidos</th><th className={`${th} text-right`}>Peso (kg)</th></tr></thead>
          <tbody>{(data ?? []).map((p) => {
            const a = agg.get(p.id as string);
            return (
              <tr key={p.id as string} className="border-t border-line">
                <td className={td}>{String(p.number)}</td>
                <td className={td}><Link href={`/logistica/planificaciones/${p.id}`} className="font-medium text-brand hover:underline">{p.name as string}</Link></td>
                <td className={td}>{STATUS[p.status as string] ?? (p.status as string)}</td>
                <td className={td}>{typeof p.ship_date === "string" ? p.ship_date.split("-").reverse().join("/") : "a confirmar"}</td>
                <td className={`${td} text-right`}>{a?.n ?? 0}</td>
                <td className={`${td} text-right`}>{(a?.kg ?? 0).toLocaleString("es-AR", { maximumFractionDigits: 1 })}</td>
              </tr>);
          })}
            {(data ?? []).length === 0 && <tr><td colSpan={6} className={`${td} text-muted`}>Todavía no hay planificaciones. Creá la primera arriba.</td></tr>}
          </tbody>
        </TableShell>
      )}
    </div>
  );
}
