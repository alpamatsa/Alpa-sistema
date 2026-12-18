import Link from "next/link";
import { notFound } from "next/navigation";
import { createPolicyAction } from "@/modules/seguros/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { EditForm } from "@/shared/ui/edit-form";
import { PolicyFields } from "../policy-fields";

export default async function NuevoSeguro() {
  if (!(await getMyPermissions()).has("insurance.create")) notFound();
  const supabase = await createClient();
  const [{ data: ins }, { data: pl }] = await Promise.all([
    supabase.from("insurers").select("id,name").eq("is_active", true).order("name"),
    supabase.from("insurance_places").select("id,name").eq("is_active", true).order("name"),
  ]);
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/seguros" className="text-sm text-muted hover:underline">Seguros</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Nuevo seguro</h1>
        <p className="max-w-3xl text-sm text-muted">Cargá la obra, las fechas y el monto. Después, en la ficha, sumás a las personas y copiás el mensaje para pedirlo por WhatsApp.</p>
      </header>
      <EditForm action={createPolicyAction} backHref="/seguros" submitLabel="Crear seguro">
        <PolicyFields v={{ workflow: "solicitada", sum_insured_per_person: 50000000 }} insurers={(ins ?? []).map((i) => [i.id as string, i.name as string])} places={(pl ?? []).map((i) => [i.id as string, i.name as string])} />
      </EditForm>
    </div>
  );
}
