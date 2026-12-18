import Link from "next/link";
import { notFound } from "next/navigation";
import { updateWorkerAction } from "@/modules/seguros/actions";
import { STATUS_LABEL, date } from "@/modules/seguros/constants";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { EditForm } from "@/shared/ui/edit-form";
import { WorkerFields } from "../worker-fields";

export default async function PersonaFicha({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("workers.read")) notFound();
  const supabase = await createClient();
  const [{ data: w }, { data: teams }, { data: cover }] = await Promise.all([
    supabase.from("workers").select("*").eq("id", id).is("deleted_at", null).maybeSingle(),
    supabase.from("worker_teams").select("id,name").eq("is_active", true).order("name"),
    supabase.from("insurance_insured").select("policy_id,removed_on").eq("worker_id", id).is("removed_on", null),
  ]);
  if (!w) notFound();
  const ids = (cover ?? []).map((c) => c.policy_id as string);
  const { data: pols } = perms.has("insurance.read") && ids.length ? await supabase.from("v_insurance_policy_list").select("id,site_name,valid_from,valid_to,status").in("id", ids).order("valid_to", { ascending: false }) : { data: [] };
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/personal" className="text-sm text-muted hover:underline">Personal</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">{w.last_name} {w.first_name}</h1>
      </header>
      <section className="glass space-y-2 rounded-2xl p-5">
        <h2 className="text-base font-semibold">Seguros en los que figura</h2>
        {(pols ?? []).length === 0 ? <p className="text-sm text-muted">Todavía no figura en ningún seguro cargado con nómina.</p> : (
          <ul className="space-y-1 text-sm">{(pols ?? []).map((p) => <li key={String(p.id)}><Link href={`/seguros/${p.id}`} className="text-brand-fg hover:underline">{p.site_name}</Link> · {date(p.valid_from)} al {date(p.valid_to)} · {STATUS_LABEL[String(p.status)] ?? p.status}</li>)}</ul>
        )}
      </section>
      {perms.has("workers.update") ? (
        <EditForm action={updateWorkerAction.bind(null, id)} backHref="/personal">
          <WorkerFields edit v={w as Record<string, string | boolean | null>} teams={(teams ?? []).map((t) => [t.id as string, t.name as string])} />
        </EditForm>
      ) : null}
    </div>
  );
}
