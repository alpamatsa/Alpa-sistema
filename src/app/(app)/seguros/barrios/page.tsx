import Link from "next/link";
import { notFound } from "next/navigation";
import { ars } from "@/modules/seguros/constants";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { PlaceForm } from "./place-form";

export default async function BarriosPage() {
  const perms = await getMyPermissions();
  if (!perms.has("insurance.read")) notFound();
  const canEdit = perms.has("insurance.update");
  const supabase = await createClient();
  const { data } = await supabase.from("insurance_places").select("*").order("name");
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/seguros" className="text-sm text-muted hover:underline">Seguros</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Barrios</h1>
        <p className="max-w-3xl text-sm text-muted">Lo que pide cada barrio o titular de obra. Al solicitar un seguro y elegir el barrio, se completa la suma mínima.</p>
      </header>
      {(data ?? []).map((p) => (
        <details key={String(p.id)} className="glass rounded-2xl p-4">
          <summary className="cursor-pointer text-sm font-medium">{p.name} <span className="ml-2 text-muted">{p.min_sum_insured ? `mínimo ${ars(p.min_sum_insured)}` : "sin monto mínimo"}</span></summary>
          <div className="mt-4"><PlaceForm p={p} canEdit={canEdit} /></div>
        </details>))}
      <PlaceForm canEdit={canEdit} />
    </div>
  );
}
