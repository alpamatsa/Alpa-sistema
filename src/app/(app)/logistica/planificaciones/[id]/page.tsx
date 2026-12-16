import Link from "next/link";
import { notFound } from "next/navigation";
import { addSaleAction, cancelOrderAction, setPlanStatusAction } from "@/modules/logistics/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { td, th } from "@/shared/ui/list-kit";

const STATUS: Record<string, string> = { EN_CARGA: "En carga", CONFIRMADA: "Confirmada", PLANIFICADA: "Planificada", APROBADA: "Aprobada", CERRADA: "Cerrada", CANCELADA: "Cancelada" };
const n = (v: unknown, d = 2) => (v === null || v === undefined ? null : Number(v).toLocaleString("es-AR", { maximumFractionDigits: d }));
type Item = { id: string; order_id: string; line_no: number; code_text: string | null; description: string; qty_sold: number; unit_sold: string | null; piece_qty: number | null; logistic_unit: string | null; meters: number | null; piece_length_m: number | null; weight_kg: number | null; warnings: string[] };

export default async function PlanPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string; ok?: string }> }) {
  const { id } = await params;
  const { err, ok } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("logistics.read")) notFound();
  const supabase = await createClient();
  const { data: plan } = await supabase.from("shipment_plans").select("*").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!plan) notFound();
  const { data: orders } = await supabase.from("shipment_orders").select("*").eq("plan_id", id).neq("status", "CANCELADO").order("number");
  const oids = (orders ?? []).map((o) => o.id as string);
  const { data: items } = oids.length ? await supabase.from("shipment_order_items").select("*").in("order_id", oids).order("line_no") : { data: [] };
  const byOrder = new Map<string, Item[]>();
  for (const it of (items ?? []) as Item[]) byOrder.set(it.order_id, [...(byOrder.get(it.order_id) ?? []), it]);
  const editable = plan.status === "EN_CARGA";
  const canAdd = perms.has("logistics.create") && editable;
  const totalKg = (orders ?? []).reduce((a, o) => a + Number(o.total_weight_kg ?? 0), 0);
  const addAction = addSaleAction.bind(null, id);
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/logistica/planificaciones" className="text-sm text-muted hover:underline">Planificaciones</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">{plan.name as string}</h1>
        <p className="text-sm text-muted">
          Planificación {String(plan.number)} · {STATUS[plan.status as string]} · Envío: {typeof plan.ship_date === "string" ? plan.ship_date.split("-").reverse().join("/") : "a confirmar"} · {(orders ?? []).length} pedidos · {totalKg.toLocaleString("es-AR", { maximumFractionDigits: 1 })} kg
        </p>
        {perms.has("logistics.update") && (plan.status === "EN_CARGA" || plan.status === "CONFIRMADA") && (
          <form action={setPlanStatusAction.bind(null, id, editable ? "CONFIRMADA" : "EN_CARGA")} className="pt-1">
            <button type="submit" className="btn-ghost">{editable ? "Confirmar pedidos" : "Reabrir para agregar pedidos"}</button>
          </form>
        )}
      </header>
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      {ok && <p role="status" className="text-sm text-emerald-600 dark:text-emerald-400">{ok}</p>}

      {canAdd && (
        <form action={addAction} className="glass grid gap-3 rounded-2xl p-4 sm:grid-cols-4">
          <label className="space-y-1.5 text-sm font-medium">Número de venta<input name="sale_number" required inputMode="numeric" placeholder="Ej.: 1099" className="field w-full font-normal" /></label>
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">Dirección de entrega<input name="address" className="field w-full font-normal" placeholder="Si ya tiene remito, se toma de ahí" /></label>
          <label className="space-y-1.5 text-sm font-medium">Teléfono de contacto<input name="phone" className="field w-full font-normal" /></label>
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">Link de Google Maps<input name="maps_url" className="field w-full font-normal" placeholder="https://maps.app.goo.gl/…" /></label>
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">Notas<input name="notes" className="field w-full font-normal" /></label>
          <div className="sm:col-span-4"><button type="submit" className="btn-primary">Agregar venta a la planificación</button></div>
        </form>
      )}

      {(orders ?? []).map((o) => {
        const its = byOrder.get(o.id as string) ?? [];
        const pending = its.filter((i) => i.weight_kg === null).length;
        return (
          <section key={o.id as string} className="glass space-y-3 rounded-2xl p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">{o.customer_name as string}</h2>
                <p className="text-sm text-muted">
                  Pedido {String(o.number)}{o.sale_id ? <> · <Link href={`/ventas/${o.sale_id}`} className="underline">ver venta</Link></> : null}
                  {" · "}{(o.delivery_address as string) ?? "dirección a confirmar"}
                  {o.maps_url ? <> · <a href={o.maps_url as string} target="_blank" rel="noreferrer" className="underline">mapa</a></> : null}
                  {o.contact_phone ? ` · ${o.contact_phone}` : ""}
                </p>
              </div>
              <div className="text-right text-sm">
                <div className="font-medium">{n(o.total_weight_kg, 1) ?? "peso pendiente"}{o.total_weight_kg !== null ? " kg" : ""}</div>
                <div className="text-muted">Largo máx.: {n(o.max_length_m) ?? "a confirmar"}{o.max_length_m !== null ? " m" : ""}</div>
              </div>
            </div>
            {pending > 0 && <p className="text-sm text-amber-600 dark:text-amber-400">{pending} renglón(es) sin peso: el total está incompleto hasta cargar los datos del material.</p>}
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="text-left"><th className={th}>Código</th><th className={th}>Producto</th><th className={`${th} text-right`}>Vendido</th><th className={`${th} text-right`}>A enviar</th><th className={`${th} text-right`}>Metros</th><th className={`${th} text-right`}>Peso (kg)</th></tr></thead>
              <tbody>{its.map((i) => (
                <tr key={i.id} className="border-t border-line">
                  <td className={`${td} font-mono text-xs`}>{i.code_text ?? ""}</td>
                  <td className={td}>{i.description}{i.warnings.length > 0 && <ul className="mt-1 list-disc pl-4 text-xs text-muted">{i.warnings.map((w, k) => <li key={k}>{w}</li>)}</ul>}</td>
                  <td className={`${td} text-right`}>{n(i.qty_sold, 4)} {i.unit_sold ?? ""}</td>
                  <td className={`${td} text-right`}>{i.piece_qty !== null ? `${n(i.piece_qty)} ${i.logistic_unit ?? ""}` : <span className="text-muted">pendiente</span>}</td>
                  <td className={`${td} text-right`}>{n(i.meters) ?? "—"}</td>
                  <td className={`${td} text-right`}>{n(i.weight_kg, 1) ?? <span className="text-muted">pendiente</span>}</td>
                </tr>))}</tbody>
            </table></div>
            {editable && perms.has("logistics.update") && (
              <form action={cancelOrderAction.bind(null, id, o.id as string)}><button type="submit" className="text-sm text-danger underline">Sacar este pedido de la planificación</button></form>
            )}
          </section>
        );
      })}
      {(orders ?? []).length === 0 && <p className="text-sm text-muted">Todavía no hay pedidos. Agregá una venta con el formulario de arriba.</p>}
    </div>
  );
}
