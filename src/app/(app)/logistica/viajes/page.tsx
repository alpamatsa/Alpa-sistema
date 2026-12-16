import Link from "next/link";
import { notFound } from "next/navigation";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader, PAGE_SIZE, Pagination, TableShell, pageFrom, td, th } from "@/shared/ui/list-kit";

const ars = (v: unknown) => (v === null || v === undefined ? "—" : `$ ${Number(v).toLocaleString("es-AR", { maximumFractionDigits: 0 })}`);
const STATUS: Record<string, string> = { APROBADO: "Aprobado", ENVIADO: "Enviado", COMPLETADO: "Completado", CANCELADO: "Cancelado" };

export default async function ViajesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const perms = await getMyPermissions();
  if (!perms.has("logistics.read")) notFound();
  const page = pageFrom(sp.page);
  const from = (page - 1) * PAGE_SIZE;
  const supabase = await createClient();
  const { data, count, error } = await supabase.from("v_shipment_trips").select("*", { count: "exact" })
    .order("trip_date", { ascending: false, nullsFirst: false }).order("number", { ascending: false }).range(from, from + PAGE_SIZE - 1);
  return (
    <div className="space-y-5">
      <header><Link href="/logistica" className="text-sm text-muted hover:underline">Logística</Link></header>
      <ListHeader title="Viajes" total={error ? null : count ?? 0}
        subtitle="Viajes planificados y terminados que llegan desde el Apps Script. El resultado es lo cobrado al cliente (sin IVA) menos lo que salió el viaje; queda vacío si falta cargar algún envío cobrado." />
      <p className="text-sm"><Link href="/logistica/dashboard" className="text-brand-fg underline">Ver dashboard de ganancias y pérdidas</Link></p>
      {error ? <ErrorBox message={error.message} /> : (
        <TableShell>
          <thead><tr><th className={th}>Fecha</th><th className={th}>Viaje</th><th className={th}>Fletero</th><th className={th}>Estado</th><th className={`${th} text-right`}>Paradas</th><th className={`${th} text-right`}>Kg</th><th className={`${th} text-right`}>Estimado</th><th className={`${th} text-right`}>Final</th><th className={`${th} text-right`}>Cobrado</th><th className={`${th} text-right`}>Resultado</th></tr></thead>
          <tbody>{(data ?? []).map((t) => (
            <tr key={t.id as string} className="border-t border-line">
              <td className={td}>{typeof t.trip_date === "string" ? t.trip_date.split("-").reverse().join("/") : "—"}</td>
              <td className={td}>{String(t.number)}</td><td className={td}>{(t.carrier_name as string) ?? "—"}</td><td className={td}>{STATUS[t.status as string]}</td>
              <td className={`${td} text-right`}>{String(t.stops ?? 0)}</td>
              <td className={`${td} text-right`}>{t.total_weight_kg === null ? "—" : Number(t.total_weight_kg).toLocaleString("es-AR", { maximumFractionDigits: 0 })}</td>
              <td className={`${td} text-right`}>{ars(t.est_cost)}</td><td className={`${td} text-right`}>{ars(t.final_cost)}</td><td className={`${td} text-right`}>{ars(t.charged_total)}</td>
              <td className={`${td} text-right font-medium ${t.result === null ? "" : Number(t.result) < 0 ? "text-danger" : "text-emerald-600 dark:text-emerald-400"}`}>{ars(t.result)}</td>
            </tr>))}
            {(data ?? []).length === 0 && <tr><td colSpan={10} className={`${td} text-muted`}>Todavía no llegaron viajes.</td></tr>}
          </tbody>
        </TableShell>
      )}
      <Pagination page={page} total={count ?? 0} params={{}} />
    </div>
  );
}
