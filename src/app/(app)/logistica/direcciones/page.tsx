import Link from "next/link";
import { notFound } from "next/navigation";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader, TableShell, td, th } from "@/shared/ui/list-kit";

const KIND: Record<string, string> = { OFICINA: "Oficina", DEPOSITO: "Depósito", PROVEEDOR: "Proveedor", CLIENTE: "Cliente", OTRO: "Otro" };

export default async function DireccionesPage() {
  const perms = await getMyPermissions();
  if (!perms.has("logistics.read")) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.from("logistics_addresses").select("*").order("kind").order("name");
  return (
    <div className="space-y-5">
      <header><Link href="/logistica" className="text-sm text-muted hover:underline">Logística</Link></header>
      <ListHeader title="Direcciones" total={error ? null : (data ?? []).length}
        subtitle="Depósitos de salida y puntos de retiro. La ubicación (latitud y longitud) se completa con el servicio de mapas; hasta entonces figura como pendiente." />
      {error ? <ErrorBox message={error.message} /> : (
        <TableShell>
          <thead><tr><th className={th}>Nombre</th><th className={th}>Tipo</th><th className={th}>Dirección</th><th className={th}>Horario</th><th className={th}>Sale mercadería</th><th className={th}>Ubicación</th></tr></thead>
          <tbody>{(data ?? []).map((a) => (
            <tr key={a.id as string} className="border-t border-line">
              <td className={`${td} font-medium`}>{a.maps_url ? <a href={a.maps_url as string} target="_blank" rel="noreferrer" className="text-brand hover:underline">{a.name as string}</a> : (a.name as string)}</td>
              <td className={td}>{KIND[a.kind as string] ?? (a.kind as string)}</td>
              <td className={td}>{(a.address as string) ?? "a confirmar"}{a.notes ? <span className="block text-xs text-muted">{a.notes as string}</span> : null}</td>
              <td className={td}>{(a.hours_text as string) ?? "a confirmar"}</td>
              <td className={td}>{a.use_as_origin ? "Sí" : "No"}</td>
              <td className={td}>{a.geo_status === "OK" ? "Confirmada" : "Pendiente"}</td>
            </tr>))}
          </tbody>
        </TableShell>
      )}
    </div>
  );
}
