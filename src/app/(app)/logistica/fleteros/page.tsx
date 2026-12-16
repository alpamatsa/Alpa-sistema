import Link from "next/link";
import { notFound } from "next/navigation";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader, TableShell, td, th } from "@/shared/ui/list-kit";

const ars = (n: unknown) => Number(n).toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
const num = (n: unknown) => (n === null || n === undefined ? "a confirmar" : Number(n).toLocaleString("es-AR", { maximumFractionDigits: 2 }));
const CONCEPT: Record<string, string> = { MINIMO_VIAJE: "Mínimo por viaje", HORA_CAMION: "Hora de camión", HORAS_MINIMAS: "Horas mínimas", AYUDANTE: "Ayudante", ESCALERAS: "Escaleras", PEON_DIA: "Peón por día" };
const MODE: Record<string, string> = { HORA: "Por hora", VIAJE_FIJO: "Viaje fijo" };

export default async function FleterosPage() {
  const perms = await getMyPermissions();
  if (!perms.has("logistics.read")) notFound();
  const supabase = await createClient();
  const [{ data: cs, error }, { data: rs }] = await Promise.all([
    supabase.from("carriers").select("*").order("name"),
    supabase.from("carrier_rates").select("*").order("valid_from", { nullsFirst: true }).order("legacy_id"),
  ]);
  const rates = (rs ?? []) as Record<string, unknown>[];
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/logistica" className="text-sm text-muted hover:underline">Logística</Link>
      </header>
      <ListHeader title="Fleteros y tarifas" total={error ? null : (cs ?? []).length}
        subtitle="Solo lectura. Las tarifas que usa el planificador son las del Apps Script; acá se ven como referencia. Lo marcado “a validar” o “incompleto” todavía necesita confirmación." />
      {error ? <ErrorBox message={error.message} /> : (
        <div className="space-y-4">
          {(cs ?? []).map((c) => {
            const mine = rates.filter((r) => r.carrier_id === c.id);
            return (
              <section key={c.id as string} className="glass rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-baseline gap-3">
                  <h2 className="text-lg font-semibold">{c.name as string}</h2>
                  <span className="chip text-xs">{MODE[c.billing_mode as string] ?? (c.billing_mode as string)}</span>
                  {c.data_status !== "OK" && <span className="chip text-xs text-amber-600 dark:text-amber-400">{c.data_status === "INCOMPLETO" ? "Incompleto" : "A validar"}</span>}
                  {!c.is_active && <span className="chip text-xs">Inactivo</span>}
                </div>
                <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                  <div><dt className="text-muted">Capacidad</dt><dd>{num(c.capacity_kg)} kg{c.tolerance_kg ? ` (+${num(c.tolerance_kg)} de tolerancia)` : ""}</dd></div>
                  <div><dt className="text-muted">Caja (largo × ancho × alto)</dt><dd>{num(c.box_length_m)} × {num(c.box_width_m)} × {num(c.box_height_m)} m</dd></div>
                  <div><dt className="text-muted">Ayudantes</dt><dd>{String(c.included_helpers)} incluidos · {String(c.quoted_helpers)} a cotizar</dd></div>
                  <div><dt className="text-muted">Peajes</dt><dd>{(c.tolls as string) ?? "a confirmar"}</dd></div>
                  <div><dt className="text-muted">Teléfono</dt><dd>{(c.phone as string) ?? "a confirmar"}</dd></div>
                </dl>
                {typeof c.notes === "string" && c.notes && <p className="text-sm text-muted">{c.notes}</p>}
                {typeof c.pending_data === "string" && c.pending_data && <p className="text-sm"><span className="font-medium">Falta confirmar:</span> {c.pending_data}</p>}
                <TableShell>
                  <thead><tr><th className={th}>Concepto</th><th className={`${th} text-right`}>Valor</th><th className={th}>Unidad</th><th className={th}>Vigente desde</th><th className={th}>Estado</th><th className={th}>Detalle</th></tr></thead>
                  <tbody>{mine.map((r) => (
                    <tr key={r.id as string} className={`border-t border-line ${r.use_in_calc ? "" : "text-muted"}`}>
                      <td className={td}>{CONCEPT[r.concept as string] ?? (r.concept as string)}</td>
                      <td className={`${td} text-right`}>{r.amount === null ? "cotizar" : r.concept === "HORAS_MINIMAS" ? `${num(r.amount)} h` : ars(r.amount)}</td>
                      <td className={td}>{(r.unit as string) ?? "—"}</td>
                      <td className={td}>{typeof r.valid_from === "string" ? r.valid_from.split("-").reverse().join("/") : "—"}</td>
                      <td className={td}>{r.use_in_calc ? "Se usa en el cálculo" : "No se usa"}{!r.confirmed ? " · sin confirmar" : ""}</td>
                      <td className={td}>{(r.condition_text as string) ?? ""}</td>
                    </tr>))}
                    {mine.length === 0 && <tr><td colSpan={6} className={`${td} text-muted`}>Sin tarifas cargadas.</td></tr>}
                  </tbody>
                </TableShell>
              </section>
            );
          })}
          {rates.some((r) => r.carrier_id === null) && (
            <p className="text-sm text-muted">Tarifa general: {rates.filter((r) => r.carrier_id === null).map((r) => `${CONCEPT[r.concept as string]} ${ars(r.amount)} ${r.unit ?? ""}`).join(" · ")} (uso futuro, no entra en el cálculo).</p>
          )}
        </div>
      )}
    </div>
  );
}
