import Link from "next/link";
import { STATUS_CLASS, STATUS_LABEL, ars, dash, date } from "@/modules/seguros/constants";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader, PAGE_SIZE, Pagination, SearchBox, TableShell, cleanQuery, pageFrom, td, th } from "@/shared/ui/list-kit";

type Row = Record<string, string | number | null>;
const ESTADOS = ["vigente", "por_vencer", "programada", "vencida", "en_tramite", "solicitada", "anulada"];

export default async function SegurosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = cleanQuery(sp.q);
  const estado = ESTADOS.includes(cleanQuery(sp.estado)) ? cleanQuery(sp.estado) : "";
  const page = pageFrom(sp.page);
  const from = (page - 1) * PAGE_SIZE;
  const supabase = await createClient();
  const canCreate = (await getMyPermissions()).has("insurance.create");
  let query = supabase.from("v_insurance_policy_list").select("*", { count: "exact" }).order("valid_to", { ascending: false }).range(from, from + PAGE_SIZE - 1);
  if (q) query = query.or(`site_name.ilike.%${q}%,policy_number.ilike.%${q}%,location.ilike.%${q}%,legacy_team_text.ilike.%${q}%`);
  if (estado) query = query.eq("status", estado);
  const [{ data, count, error }, { data: all }] = await Promise.all([query, supabase.from("v_insurance_policy_list").select("status,insurer_name,premium_total,valid_from,workflow")]);
  const ids = ((data ?? []) as Row[]).map((r) => String(r.id));
  const { data: fl } = ids.length ? await supabase.from("insurance_files").select("id,policy_id,created_at").in("policy_id", ids).order("created_at", { ascending: false }) : { data: [] };
  const fileOf = new Map<string, string>();
  for (const f of fl ?? []) if (!fileOf.has(String(f.policy_id))) fileOf.set(String(f.policy_id), String(f.id));
  // Gasto por aseguradora: premio de los seguros emitidos (sin anulados ni solicitudes).
  const month = new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).slice(0, 7);
  const spend = new Map<string, { total: number; month: number; n: number; noPrice: number }>();
  for (const r of all ?? []) {
    if (r.workflow !== "emitida") continue;
    const k = String(r.insurer_name), e = spend.get(k) ?? { total: 0, month: 0, n: 0, noPrice: 0 };
    e.n++;
    if (r.premium_total === null) e.noPrice++;
    else { e.total += Number(r.premium_total); if (String(r.valid_from).startsWith(month)) e.month += Number(r.premium_total); }
    spend.set(k, e);
  }
  const rows = (data ?? []) as Row[];
  const tally = new Map<string, number>();
  for (const r of all ?? []) tally.set(String(r.status), (tally.get(String(r.status)) ?? 0) + 1);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <ListHeader title="Seguros" total={error ? null : count ?? 0}
          subtitle="Seguros de accidentes personales de los colocadores, por obra y fecha. “Solicitar seguro” arma el pedido con el mensaje para WhatsApp; “Crear seguro” registra el que ya emitió la aseguradora, con su PDF. Tocá una obra para ver la nómina o el mensaje. Cuando le quedan 3 días o menos, figura como “Por vencer”." />
        {canCreate ? <div className="flex gap-2"><Link href="/seguros/barrios" className="btn-ghost">Barrios</Link><Link href="/seguros/nueva" className="btn-ghost">Solicitar seguro</Link><Link href="/seguros/emitir" className="btn-primary">Crear seguro</Link></div> : <Link href="/seguros/barrios" className="btn-ghost">Barrios</Link>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {["La Meridional", "Federación Patronal"].map((k) => {
          const e = spend.get(k) ?? { total: 0, month: 0, n: 0, noPrice: 0 };
          return (
            <div key={k} className="glass rounded-2xl px-4 py-3.5">
              <div className="text-xs text-muted">Gasto en {k}</div>
              <div className="mt-1 text-xl font-semibold tabular-nums text-brand-fg">{ars(e.total)}</div>
              <div className="mt-0.5 text-xs text-muted">Este mes {ars(e.month)} · {e.n} seguro{e.n === 1 ? "" : "s"}{e.noPrice ? ` (${e.noPrice} sin importe cargado)` : ""}</div>
            </div>);
        })}
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        <Link href="?" className={`chip ${!estado ? "text-brand-fg" : ""}`}>Todos · {all?.length ?? 0}</Link>
        {ESTADOS.filter((e) => tally.get(e)).map((e) => <Link key={e} href={`?estado=${e}`} className={`chip ${STATUS_CLASS[e] ?? ""} ${estado === e ? "ring-1 ring-brand" : ""}`}>{STATUS_LABEL[e]} · {tally.get(e)}</Link>)}
      </div>
      <SearchBox q={q} placeholder="Obra, ubicación, póliza o equipo…" extra={estado ? <input type="hidden" name="estado" value={estado} /> : null} />
      {error ? <ErrorBox message={error.message} /> : rows.length === 0 ? <p className="text-sm text-muted">No hay seguros con esos filtros.</p> : (
        <TableShell id="tabla-seguros">
          <thead><tr className="border-b border-line">{["Obra", "Estado", "Aseguradora", "Desde", "Hasta", "Personas", "Suma por persona", "Póliza", "Costo/persona/día", "Seguro"].map((h) => <th key={h} className={`${th} whitespace-nowrap`}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={String(r.id)} className="border-b border-line last:border-0">
              <td className={td}><Link href={`/seguros/${r.id}`} className="text-brand-fg hover:underline">{r.site_name}</Link>{r.location ? <div className="text-xs text-muted">{r.location}</div> : null}</td>
              <td className={`${td} whitespace-nowrap`}><span className={`chip ${STATUS_CLASS[String(r.status)] ?? ""}`}>{STATUS_LABEL[String(r.status)] ?? r.status}</span>{r.status === "por_vencer" && <div className="mt-1 text-xs text-muted">{Number(r.days_left) === 0 ? "vence hoy" : `faltan ${r.days_left} d.`}</div>}</td>
              <td className={`${td} whitespace-nowrap`}>{dash(r.insurer_name)}</td>
              <td className={`${td} whitespace-nowrap`}>{date(r.valid_from)}</td>
              <td className={`${td} whitespace-nowrap`}>{date(r.valid_to)}</td>
              <td className={`${td} text-right`}>{Number(r.persons) || "—"}</td>
              <td className={`${td} whitespace-nowrap text-right`}>{ars(r.sum_insured_per_person)}</td>
              <td className={`${td} whitespace-nowrap font-mono text-xs`}>{dash(r.policy_number)}</td>
              <td className={`${td} whitespace-nowrap text-right`}>{r.cost_per_person_day ? ars(r.cost_per_person_day) : "—"}</td>
              <td className={`${td} whitespace-nowrap`}>{fileOf.get(String(r.id)) ? <a href={`/seguros/${r.id}/archivo?f=${fileOf.get(String(r.id))}`} target="_blank" rel="noreferrer" className="chip text-brand-fg hover:underline">PDF</a> : <span className="text-muted">—</span>}</td>
            </tr>))}</tbody>
        </TableShell>
      )}
      <Pagination page={page} total={count ?? 0} params={{ q, estado }} />
    </div>
  );
}
