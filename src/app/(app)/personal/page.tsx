import Link from "next/link";
import { COVERAGE, date, dash, fmtCuit } from "@/modules/seguros/constants";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader, PAGE_SIZE, Pagination, SearchBox, TableShell, cleanQuery, pageFrom, td, th } from "@/shared/ui/list-kit";

type Row = Record<string, string | number | string[] | null>;

export default async function PersonalPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = cleanQuery(sp.q);
  const team = cleanQuery(sp.equipo);
  const falta = cleanQuery(sp.falta) === "1";
  const page = pageFrom(sp.page);
  const from = (page - 1) * PAGE_SIZE;
  const supabase = await createClient();
  const canCreate = (await getMyPermissions()).has("workers.create");
  const { data: teams } = await supabase.from("worker_teams").select("id,name").order("name");
  let query = supabase.from("v_worker_list").select("*", { count: "exact" }).order("last_name").order("first_name").range(from, from + PAGE_SIZE - 1);
  if (q) query = query.or(`full_name.ilike.%${q}%,dni.ilike.%${q}%,cuit.ilike.%${q}%`);
  if (/^[0-9a-f-]{36}$/i.test(team)) query = query.eq("team_id", team);
  if (falta) query = query.not("missing", "eq", "{}");
  const { data, count, error } = await query;
  const rows = (data ?? []) as Row[];
  const cov = Object.fromEntries(COVERAGE);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <ListHeader title="Personal" total={error ? null : count ?? 0}
          subtitle="Colocadores, equipo de ALPA y logística que van a obra, con los datos que piden los seguros. Los datos personales (DNI, CUIT, nacimiento) solo los ve quien tenga permiso. Lo que falta figura como “a confirmar”." />
        {canCreate && <Link href="/personal/nuevo" className="btn-primary">Nueva persona</Link>}
      </div>
      <SearchBox q={q} placeholder="Nombre, DNI o CUIT…" extra={<>
        <select name="equipo" defaultValue={team} className="field" aria-label="Equipo"><option value="">Todos los equipos</option>{(teams ?? []).map((t) => <option key={String(t.id)} value={String(t.id)}>{t.name}</option>)}</select>
        <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="falta" value="1" defaultChecked={falta} className="h-4 w-4" />Con datos a confirmar</label>
      </>} />
      {error ? <ErrorBox message={error.message} /> : rows.length === 0 ? <p className="text-sm text-muted">No hay personas con esos filtros.</p> : (
        <TableShell id="tabla-personal">
          <thead><tr className="border-b border-line">{["Apellido y nombre", "Equipo", "DNI", "CUIT", "Nacimiento", "Edad", "Cobertura", "Seguros vigentes"].map((h) => <th key={h} className={`${th} whitespace-nowrap`}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={String(r.id)} className="border-b border-line last:border-0">
              <td className={td}><Link href={`/personal/${r.id}`} className="text-brand-fg hover:underline">{r.last_name} {r.first_name}</Link>{r.job_text ? <span className="chip ml-2">{r.job_text}</span> : null}</td>
              <td className={`${td} whitespace-nowrap`}>{dash(r.team_name)}</td>
              <td className={td}>{dash(r.dni)}</td>
              <td className={`${td} whitespace-nowrap`}>{r.cuit ? fmtCuit(r.cuit) : <span className="chip">a confirmar</span>}</td>
              <td className={`${td} whitespace-nowrap`}>{r.birth_date ? date(r.birth_date) : <span className="chip">a confirmar</span>}</td>
              <td className={td}>{r.age ?? "—"}{Number(r.age) < 18 && r.age !== null ? <span className="chip ml-1 !bg-amber-500/15">menor</span> : Number(r.age) > 65 ? <span className="chip ml-1 !bg-amber-500/15">+65</span> : null}</td>
              <td className={`${td} whitespace-nowrap`}>{cov[String(r.coverage)] ?? r.coverage}</td>
              <td className={`${td} text-right`}>{Number(r.active_policies) || "—"}</td>
            </tr>))}</tbody>
        </TableShell>
      )}
      <Pagination page={page} total={count ?? 0} params={{ q, equipo: team, falta: falta ? "1" : "" }} />
    </div>
  );
}
