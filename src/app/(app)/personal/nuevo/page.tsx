import Link from "next/link";
import { notFound } from "next/navigation";
import { createWorkerAction } from "@/modules/seguros/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { EditForm } from "@/shared/ui/edit-form";
import { WorkerFields } from "../worker-fields";

export default async function NuevaPersona() {
  if (!(await getMyPermissions()).has("workers.create")) notFound();
  const supabase = await createClient();
  const { data: teams } = await supabase.from("worker_teams").select("id,name").eq("is_active", true).order("name");
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/personal" className="text-sm text-muted hover:underline">Personal</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Nueva persona</h1>
        <p className="max-w-3xl text-sm text-muted">Los datos personales solo los ve quien tenga permiso para el personal.</p>
      </header>
      <EditForm action={createWorkerAction} backHref="/personal" submitLabel="Guardar persona"><WorkerFields v={{}} teams={(teams ?? []).map((t) => [t.id as string, t.name as string])} /></EditForm>
    </div>
  );
}
