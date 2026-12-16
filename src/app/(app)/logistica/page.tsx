import Link from "next/link";
import { notFound } from "next/navigation";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader } from "@/shared/ui/list-kit";

export default async function LogisticaPage() {
  const perms = await getMyPermissions();
  if (!perms.has("logistics.read")) notFound();
  const supabase = await createClient();
  const [c, a, m, mi, mc] = await Promise.all([
    supabase.from("carriers").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase.from("logistics_addresses").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase.from("logistics_materials").select("id", { count: "exact", head: true }).eq("is_active", true),
    supabase.from("logistics_materials").select("id", { count: "exact", head: true }).eq("is_active", true).neq("status", "OK"),
    supabase.from("logistics_addresses").select("id", { count: "exact", head: true }).eq("is_active", true).neq("geo_status", "OK"),
  ]);
  const err = c.error ?? a.error ?? m.error ?? mi.error ?? mc.error;
  const cards: { href: string; title: string; text: string; n: number | null }[] = [
    { href: "/logistica/planificaciones", title: "Planificaciones de envío", text: "Juntá ventas en una planificación y calculá unidades, largo y peso de cada pedido.", n: null },
    { href: "/logistica/viajes", title: "Viajes", text: "Viajes planificados y terminados que llegan desde el Apps Script, con costo y resultado.", n: null },
    { href: "/logistica/dashboard", title: "Dashboard de envíos", text: "Ganancias y pérdidas de los envíos por mes y por fletero, y estimado vs. real.", n: null },
    { href: "/logistica/fleteros", title: "Fleteros y tarifas", text: "Capacidad, caja, modalidad de cobro y tarifas vigentes de cada fletero.", n: c.count },
    { href: "/logistica/direcciones", title: "Direcciones", text: "Oficina, depósitos y proveedores con sus horarios y ubicación.", n: a.count },
    { href: "/logistica/materiales", title: "Materiales", text: "Peso, largo y unidad de flete de cada material, vinculados a los productos.", n: m.count },
    { href: "/logistica/conexion", title: "Conexión con el Apps Script", text: "Códigos de acceso para que el Apps Script lea pedidos y envíe viajes.", n: null },
    { href: "/logistica/configuracion", title: "Configuración", text: "Tiempos de carga y descarga, jornada máxima, redondeo de horas y otros parámetros del planificador.", n: null },
  ];
  return (
    <div className="space-y-5">
      <ListHeader title="Logística" total={null}
        subtitle="Datos base del sistema de envíos: fleteros, tarifas, direcciones y materiales. El planificador de viajes se suma en las próximas etapas." />
      {err ? <ErrorBox message={err.message} /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {cards.map((k) => (
              <Link key={k.href} href={k.href} className="glass block rounded-2xl p-5 transition hover:shadow-md">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-lg font-semibold">{k.title}</h2>
                  {k.n !== null && <span className="chip text-sm font-medium text-brand-fg">{k.n}</span>}
                </div>
                <p className="mt-1.5 text-sm text-muted">{k.text}</p>
              </Link>
            ))}
          </div>
          <p className="text-sm text-muted">
            Pendientes de validación: {mi.count ?? 0} materiales sin datos completos y {mc.count ?? 0} direcciones sin ubicación confirmada.
          </p>
        </>
      )}
    </div>
  );
}
