import Link from "next/link";
import { notFound } from "next/navigation";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader } from "@/shared/ui/list-kit";
import { ConfigForm } from "./config-form";

export default async function ConfiguracionPage() {
  const perms = await getMyPermissions();
  if (!perms.has("logistics.read")) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.from("logistics_config").select("key,value,description").order("key");
  return (
    <div className="space-y-5">
      <header><Link href="/logistica" className="text-sm text-muted hover:underline">Logística</Link></header>
      <ListHeader title="Configuración de logística" total={null}
        subtitle="Parámetros que usa el planificador para estimar tiempos y armar viajes. Los marcados “estimado” o “a confirmar” hay que ajustarlos con viajes reales." />
      {error ? <ErrorBox message={error.message} /> : <ConfigForm rows={(data ?? []) as { key: string; value: string | null; description: string | null }[]} canEdit={perms.has("logistics.update")} />}
    </div>
  );
}
