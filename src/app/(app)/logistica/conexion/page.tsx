import Link from "next/link";
import { notFound } from "next/navigation";
import { revokeTokenAction } from "@/modules/logistics/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader, TableShell, td, th } from "@/shared/ui/list-kit";
import { TokenForm } from "./token-form";

const dt = (s: unknown) => (typeof s === "string" ? new Date(s).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" }) : "—");

export default async function ConexionPage() {
  const perms = await getMyPermissions();
  if (!perms.has("logistics.read")) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_api_tokens");
  const rows = (data ?? []) as { id: string; name: string; created_at: string; last_used_at: string | null; revoked_at: string | null }[];
  return (
    <div className="space-y-5">
      <header><Link href="/logistica" className="text-sm text-muted hover:underline">Logística</Link></header>
      <ListHeader title="Conexión con el Apps Script" total={null}
        subtitle="Con un código de conexión, tu Apps Script lee las planificaciones del sistema y le manda los viajes aprobados y terminados. Solo el administrador general puede generarlos." />
      {error ? <ErrorBox message="Esta sección es solo para el administrador general." /> : (
        <>
          <TokenForm />
          <TableShell>
            <thead><tr><th className={th}>Nombre</th><th className={th}>Creado</th><th className={th}>Último uso</th><th className={th}>Estado</th><th className={th}><span className="sr-only">Acción</span></th></tr></thead>
            <tbody>{rows.map((t) => (
              <tr key={t.id} className="border-t border-line">
                <td className={td}>{t.name}</td><td className={td}>{dt(t.created_at)}</td><td className={td}>{dt(t.last_used_at)}</td>
                <td className={td}>{t.revoked_at ? "Dado de baja" : "Activo"}</td>
                <td className={td}>{!t.revoked_at && <form action={revokeTokenAction.bind(null, t.id)}><button type="submit" className="text-sm text-danger underline">Dar de baja</button></form>}</td>
              </tr>))}
              {rows.length === 0 && <tr><td colSpan={5} className={`${td} text-muted`}>Todavía no hay códigos.</td></tr>}
            </tbody>
          </TableShell>
        </>
      )}
    </div>
  );
}
