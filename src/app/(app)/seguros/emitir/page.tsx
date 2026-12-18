import Link from "next/link";
import { notFound } from "next/navigation";
import { date } from "@/modules/seguros/constants";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { IssueForm } from "./issue-form";

export default async function CrearSeguro({ searchParams }: { searchParams: Promise<{ solicitud?: string }> }) {
  const { solicitud } = await searchParams;
  if (!(await getMyPermissions()).has("insurance.update")) notFound();
  const supabase = await createClient();
  const [{ data: pend }, { data: ins }] = await Promise.all([
    supabase.from("v_insurance_policy_list").select("id,site_name,valid_from,valid_to,insurer_id,activity,persons").in("workflow", ["solicitada", "en_tramite"]).order("valid_from"),
    supabase.from("insurers").select("id,name,code").eq("is_active", true).order("name"),
  ]);
  const list = (pend ?? []).map((p) => ({ id: p.id as string, label: `${p.site_name} · ${date(p.valid_from)} al ${date(p.valid_to)} · ${p.persons} personas`, insurer_id: p.insurer_id as string, valid_from: p.valid_from as string, valid_to: p.valid_to as string, activity: (p.activity as string) ?? null }));
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/seguros" className="text-sm text-muted hover:underline">Seguros</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Crear seguro</h1>
        <p className="max-w-3xl text-sm text-muted">Elegí la solicitud que la aseguradora ya emitió, completá los datos de la póliza y adjuntá el PDF. El seguro pasa a la lista como emitido.</p>
      </header>
      {list.length === 0
        ? <p className="text-sm text-muted">No hay solicitudes pendientes. Primero cargá una con <Link href="/seguros/nueva" className="text-brand-fg underline">Solicitar seguro</Link>.</p>
        : <IssueForm pending={list} insurers={(ins ?? []).map((i) => ({ id: i.id as string, name: i.name as string, code: i.code as string }))} initial={list.some((p) => p.id === solicitud) ? solicitud! : list[0].id} />}
    </div>
  );
}
