import Link from "next/link";
import { date } from "@/modules/seguros/constants";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";

/** Aviso en Inicio: seguros que vencen en 3 días o menos. Solo lo ve quien tenga permiso de seguros. */
export async function InsuranceAlerts() {
  if (!(await getMyPermissions()).has("insurance.read")) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("v_insurance_policy_list").select("id,site_name,valid_to,days_left,persons").eq("status", "por_vencer").order("valid_to");
  if (!data?.length) return null;
  return (
    <section className="glass rounded-2xl border border-amber-500/40 p-4" aria-label="Seguros por vencer">
      <h2 className="text-sm font-semibold text-amber-700 dark:text-amber-300">Seguros por vencer ({data.length})</h2>
      <ul className="mt-2 space-y-1 text-sm">
        {data.map((p) => (
          <li key={String(p.id)}><Link href={`/seguros/${p.id}`} className="text-brand-fg hover:underline">{p.site_name}</Link>
            {" · "}{Number(p.days_left) === 0 ? "vence hoy" : `vence el ${date(p.valid_to)} (faltan ${p.days_left} d.)`}{Number(p.persons) ? ` · ${p.persons} personas` : ""}</li>))}
      </ul>
    </section>
  );
}
