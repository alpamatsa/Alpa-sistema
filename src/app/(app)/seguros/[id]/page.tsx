import Link from "next/link";
import { notFound } from "next/navigation";
import { deletePolicyAction, setWorkflowAction, addInsuredAction, addNoRepeatAction, removeInsuredAction, removeNoRepeatAction, updatePolicyAction } from "@/modules/seguros/actions";
import { STATUS_CLASS, STATUS_LABEL, ars, dash, date, fmtCuit } from "@/modules/seguros/constants";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { CopyButton } from "@/shared/ui/copy-button";
import { Confirm, EditForm } from "@/shared/ui/edit-form";
import { TableShell, td, th } from "@/shared/ui/list-kit";
import { WorkerPicker } from "@/shared/ui/worker-picker";
import { PolicyFields } from "../policy-fields";

type R = Record<string, string | number | null>;
const section = "glass space-y-3 rounded-2xl p-5";

export default async function SeguroFicha({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { id } = await params;
  const { err } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("insurance.read")) notFound();
  const canEdit = perms.has("insurance.update");
  const canWorkers = perms.has("workers.read");
  const supabase = await createClient();
  const [{ data: p }, { data: full }, { data: ins }, { data: pl }, { data: nr }, { data: insured }, { data: files }] = await Promise.all([
    supabase.from("v_insurance_policy_list").select("*").eq("id", id).maybeSingle(),
    supabase.from("insurance_policies").select("*").eq("id", id).maybeSingle(),
    supabase.from("insurers").select("id,name").order("name"),
    supabase.from("insurance_places").select("id,name,cuit,min_sum_insured,requirements").order("name"),
    supabase.from("insurance_no_repeat").select("id,name,cuit").eq("policy_id", id).order("created_at"),
    supabase.from("insurance_insured").select("id,worker_id,added_on,removed_on").eq("policy_id", id).is("removed_on", null),
    supabase.from("insurance_files").select("id,file_name,kind,created_at").eq("policy_id", id).order("created_at"),
  ]);
  if (!p || !full) notFound();
  const place = (pl ?? []).find((x) => x.id === p.place_id);
  const ids = (insured ?? []).map((i) => i.worker_id as string);
  const { data: ws } = canWorkers && ids.length ? await supabase.from("v_worker_list").select("id,full_name,first_name,last_name,dni,cuit,birth_date,team_name,missing").in("id", ids).order("last_name") : { data: [] as R[] };
  const workers = (ws ?? []) as R[];
  const insuredOf = new Map((insured ?? []).map((i) => [i.worker_id as string, i.id as string]));
  const { data: pool } = canEdit && canWorkers ? await supabase.from("v_worker_list").select("id,full_name,team_name,dni").eq("is_active", true).order("team_name").order("last_name") : { data: [] as R[] };
  const candidates = ((pool ?? []) as R[]).filter((w) => !insuredOf.has(String(w.id)));
  const noRepeat = (nr ?? []) as R[];
  const missingAny = workers.filter((w) => (w.missing as unknown as string[] | null)?.length);

  // Mensaje para pedir la cobertura por WhatsApp (se copia y se pega).
  const n = workers.length || Number(p.persons) || 0;
  const lines = [
    `Hola! Necesito un seguro de accidentes personales para la obra ${p.site_name}${p.location ? ` (${p.location})` : ""}.`,
    `Desde: ${date(p.valid_from)}`, `Hasta: ${date(p.valid_to)}`,
    `Personas: ${n}`, `Monto por persona: ${ars(p.sum_insured_per_person)}`,
    ...(noRepeat.length ? ["Cláusula de no repetición a favor de:", ...noRepeat.map((x) => `- ${x.name}${x.cuit ? ` (CUIT ${fmtCuit(x.cuit)})` : ""}`)] : place?.cuit ? [`Cláusula de no repetición a favor de: ${place.name} (CUIT ${fmtCuit(place.cuit)})`] : []),
    ...(workers.length ? ["", "Nómina:", ...workers.map((w, i) => `${i + 1}. ${String(w.last_name).toUpperCase()} ${w.first_name} - DNI ${w.dni}${w.cuit ? ` - CUIT ${fmtCuit(w.cuit)}` : ""}${w.birth_date ? ` - Nac. ${date(w.birth_date)}` : ""}`)] : []),
  ];
  const message = lines.join("\n");
  const cardsKpi = (label: string, value: string) => <div className="glass rounded-2xl px-4 py-3.5"><div className="text-xs text-muted">{label}</div><div className="mt-1 text-lg font-semibold tabular-nums">{value}</div></div>;

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/seguros" className="text-sm text-muted hover:underline">Seguros</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">{p.site_name} <span className={`chip ml-2 align-middle text-sm ${STATUS_CLASS[String(p.status)] ?? ""}`}>{STATUS_LABEL[String(p.status)] ?? p.status}</span></h1>
        <p className="text-sm text-muted">{p.insurer_name} · {date(p.valid_from)} al {date(p.valid_to)}{p.policy_number ? ` · Póliza ${p.policy_number}` : ""}</p>
      </header>

      {(p.status === "solicitada" || p.status === "en_tramite") && canEdit && (
        <section className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
          <p className="text-sm">{p.status === "solicitada" ? "Pedido listo para mandar a la aseguradora." : "La aseguradora está tramitando el seguro."} Cuando te llegue el PDF, creá el seguro.</p>
          <div className="flex gap-2">
            {p.status === "solicitada" && <form action={setWorkflowAction.bind(null, id, "en_tramite")}><button className="btn-ghost">Ya lo pedí</button></form>}
            <Link href={`/seguros/emitir?solicitud=${id}`} className="btn-primary">Crear seguro</Link>
          </div>
        </section>
      )}

      <div className="grid gap-3 sm:grid-cols-4">
        {cardsKpi("Personas", String(n || "—"))}
        {cardsKpi("Suma por persona", ars(p.sum_insured_per_person))}
        {cardsKpi("Premio total", ars(p.premium_total))}
        {cardsKpi("Costo por persona y día", p.cost_per_person_day ? ars(p.cost_per_person_day) : "—")}
      </div>

      {place && (
        <section className={section}>
          <h2 className="text-base font-semibold">{place.name}</h2>
          <p className="text-sm text-muted">{place.min_sum_insured ? `Pide cobertura mínima de ${ars(place.min_sum_insured)}.` : "Sin monto mínimo cargado."} {place.requirements ?? ""}</p>
          {place.min_sum_insured && Number(p.sum_insured_per_person) < Number(place.min_sum_insured) && <p className="text-sm text-danger">La suma asegurada de este seguro es menor a la que pide el barrio.</p>}
        </section>
      )}

      {(files ?? []).length > 0 && (
        <section className={section}>
          <h2 className="text-base font-semibold">Archivos</h2>
          <ul className="space-y-1 text-sm">{(files ?? []).map((f) => <li key={String(f.id)}><a href={`/seguros/${id}/archivo?f=${f.id}`} target="_blank" rel="noreferrer" className="text-brand-fg underline">{String(f.file_name)}</a></li>)}</ul>
        </section>
      )}

      {(p.status === "solicitada" || p.status === "en_tramite") && (
        <section className={section}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Mensaje para WhatsApp</h2>
            <CopyButton text={message} />
          </div>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-xl border border-line p-3 text-sm">{message}</pre>
          <p className="text-xs text-muted">Se arma con los datos de esta ficha. Si la nómina no está cargada, el mensaje sale sin la lista de personas.</p>
        </section>
      )}

      <section className={section}>
        <h2 className="text-base font-semibold">Nómina {workers.length ? `(${workers.length})` : ""}</h2>
        {!canWorkers ? <p className="text-sm text-muted">Tu usuario no tiene permiso para ver los datos del personal.</p> : workers.length === 0 ? <p className="text-sm text-muted">Todavía no hay personas cargadas en este seguro{p.legacy_team_text ? `. Equipo en la planilla: ${p.legacy_team_text}` : ""}.</p> : (
          <TableShell>
            <thead><tr className="border-b border-line">{["Apellido y nombre", "DNI", "CUIT", "Nacimiento", "Equipo", ""].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody>{workers.map((w) => (
              <tr key={String(w.id)} className="border-b border-line last:border-0">
                <td className={td}><Link href={`/personal/${w.id}`} className="text-brand-fg hover:underline">{String(w.last_name)} {String(w.first_name)}</Link></td>
                <td className={td}>{dash(w.dni)}</td><td className={td}>{fmtCuit(w.cuit) === "—" ? <span className="chip">a confirmar</span> : fmtCuit(w.cuit)}</td>
                <td className={td}>{w.birth_date ? date(w.birth_date) : <span className="chip">a confirmar</span>}</td><td className={td}>{dash(w.team_name)}</td>
                <td className={td}>{canEdit && <form action={removeInsuredAction.bind(null, id, insuredOf.get(String(w.id)) ?? "")}><button className="text-sm text-danger hover:underline">Sacar</button></form>}</td>
              </tr>))}</tbody>
          </TableShell>
        )}
        {missingAny.length > 0 && <p className="text-xs text-muted">{missingAny.length} persona(s) con datos a confirmar (CUIT o fecha de nacimiento): completalos antes de pedir el seguro.</p>}
        {canEdit && canWorkers && candidates.length > 0 && (
          <form action={addInsuredAction.bind(null, id)} className="space-y-2 rounded-xl border border-line p-3">
            <h3 className="text-sm font-medium">Agregar personas</h3>
            <WorkerPicker workers={candidates.map((w) => ({ id: String(w.id), name: String(w.full_name), dni: String(w.dni), team: (w.team_name as string) ?? null }))} />
            <button className="btn-primary">Agregar a la nómina</button>
          </form>
        )}
      </section>

      <section className={section}>
        <h2 className="text-base font-semibold">Cláusula de no repetición</h2>
        <p className="text-sm text-muted">Los barrios o titulares de obra que piden estar nombrados en el seguro, con su CUIT.</p>
        {noRepeat.length === 0 ? <p className="text-sm text-muted">Sin cláusula cargada.</p> : (
          <ul className="space-y-1 text-sm">{noRepeat.map((x) => (
            <li key={String(x.id)} className="flex items-center justify-between gap-3"><span>{x.name}{x.cuit ? ` · CUIT ${fmtCuit(x.cuit)}` : ""}</span>
              {canEdit && <form action={removeNoRepeatAction.bind(null, id, String(x.id))}><button className="text-danger hover:underline">Quitar</button></form>}</li>))}</ul>
        )}
        {canEdit && (
          <form action={addNoRepeatAction.bind(null, id)} className="flex flex-wrap items-end gap-2">
            <label className="space-y-1 text-sm font-medium">Nombre<input name="name" required className="field block font-normal" defaultValue={place?.name ?? ""} /></label>
            <label className="space-y-1 text-sm font-medium">CUIT<input name="cuit" className="field block font-normal" defaultValue={place?.cuit ?? ""} placeholder="30-12345678-9" /></label>
            <button className="btn-ghost">Agregar</button>
          </form>
        )}
      </section>

      {canEdit ? (
        <EditForm action={updatePolicyAction.bind(null, id)} backHref="/seguros">
          <PolicyFields v={full as R} insurers={(ins ?? []).map((i) => [i.id as string, i.name as string])} places={(pl ?? []).map((i) => [i.id as string, i.name as string])} />
        </EditForm>
      ) : null}

      {canEdit && (
        <section className={`${section} border border-red-500/30`}>
          <h2 className="text-base font-semibold">Eliminar seguro</h2>
          <p className="text-sm text-muted">Sale de la lista y de los avisos. Queda registrado en el historial de cambios y se puede recuperar pidiéndolo.</p>
          {err && <p role="alert" className="text-sm text-danger">{err}</p>}
          <form action={deletePolicyAction.bind(null, id)} className="space-y-3">
            <Confirm name="confirm" label={`Confirmo que quiero eliminar el seguro de ${p.site_name} (${date(p.valid_from)} al ${date(p.valid_to)}).`} />
            <button className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">Eliminar seguro</button>
          </form>
        </section>
      )}
    </div>
  );
}
