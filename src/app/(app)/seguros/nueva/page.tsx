import Link from "next/link";
import { notFound } from "next/navigation";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { RequestForm } from "./request-form";

export default async function SolicitarSeguro() {
  const perms = await getMyPermissions();
  if (!perms.has("insurance.create") || !perms.has("workers.read")) notFound();
  const supabase = await createClient();
  const [{ data: ins }, { data: pl }, { data: ws }] = await Promise.all([
    supabase.from("insurers").select("id,name").eq("is_active", true).order("name"),
    supabase.from("insurance_places").select("id,name,min_sum_insured").eq("is_active", true).order("name"),
    supabase.from("v_worker_list").select("id,full_name,dni,team_name").eq("is_active", true).order("last_name"),
  ]);
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/seguros" className="text-sm text-muted hover:underline">Seguros</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Solicitar seguro</h1>
        <p className="max-w-3xl text-sm text-muted">Cargá la obra, las fechas y las personas. Al guardar te armo el mensaje para copiar y pegar en WhatsApp. Cuando la aseguradora te mande el PDF, usá “Crear seguro”.</p>
      </header>
      <RequestForm insurers={(ins ?? []).map((i) => [i.id as string, i.name as string])} places={(pl ?? []).map((i) => [i.id as string, i.name as string, i.min_sum_insured ? Number(i.min_sum_insured) : null] as [string, string, number | null])}
        workers={(ws ?? []).map((w) => ({ id: w.id as string, name: w.full_name as string, dni: w.dni as string, team: (w.team_name as string) ?? null }))} />
    </div>
  );
}
