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
  const [{ data, count, error }, { data: all }] = await Promise.all([query, supabase.from("v_insurance_policy_list").select("status")]);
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
      <div className="flex flex-wrap gap-2 text-xs">
        <Link href="?" className={`chip ${!estado ? "text-brand-fg" : ""}`}>Todos · {all?.length ?? 0}</Link>
        {ESTADOS.filter((e) => tally.get(e)).map((e) => <Link key={e} href={`?estado=${e}`} className={`chip ${STATUS_CLASS[e] ?? ""} ${estado === e ? "ring-1 ring-brand" : ""}`}>{STATUS_LABEL[e]} · {tally.get(e)}</Link>)}
      </div>
      <SearchBox q={q} placeholder="Obra, ubicación, póliza o equipo…" extra={estado ? <input type="hidden" name="estado" value={estado} /> : null} />
      {error ? <ErrorBox message={error.message} /> : rows.length === 0 ? <p className="text-sm text-muted">No hay seguros con esos filtros.</p> : (
        <TableShell id="tabla-seguros">
          <thead><tr className="border-b border-line">{["Obra", "Estado", "Aseguradora", "Desde", "Hasta", "Personas", "Suma por persona", "Póliza", "Costo/persona/día"].map((h) => <th key={h} className={`${th} whitespace-nowrap`}>{h}</th>)}</tr></thead>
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
            </tr>))}</tbody>
        </TableShell>
      )}
      <Pagination page={page} total={count ?? 0} params={{ q, estado }} />
    </div>
  );
}
