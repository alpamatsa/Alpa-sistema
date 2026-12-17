import Link from "next/link";
import { notFound } from "next/navigation";
import { STATUS_LABEL } from "@/modules/imports/constants";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader, TableShell, td, th } from "@/shared/ui/list-kit";

const ars = (v: unknown) => (v === null || v === undefined ? "—" : `$ ${Number(v).toLocaleString("es-AR", { maximumFractionDigits: 0 })}`);
const dt = (v: unknown) => (typeof v === "string" && v ? v.split("-").reverse().join("/") : "—");

export default async function ImportacionesPage() {
  const perms = await getMyPermissions();
  if (!perms.has("purchases.read")) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.from("v_import_shipment_list").select("*").order("number", { ascending: false }).limit(200);
  return (
    <div className="space-y-5">
      <ListHeader title="Importaciones" total={error ? null : (data ?? []).length}
        subtitle="Embarques del exterior: pedido, productos, costos de importación y costo final puesto en el depósito." />
      {perms.has("purchases.create") && <p><Link href="/importaciones/nueva" className="btn-primary inline-flex">Nueva importación</Link></p>}
      {error ? <ErrorBox message={error.message} /> : (
        <TableShell>
          <thead><tr><th className={th}>N°</th><th className={th}>Proveedor</th><th className={th}>Referencia</th><th className={th}>Estado</th><th className={th}>Llegada estimada</th>
            <th className={`${th} text-right`}>Mercadería</th><th className={`${th} text-right`}>Costos (ARS)</th></tr></thead>
          <tbody>{(data ?? []).map((s) => (
            <tr key={s.id as string} className="border-t border-line">
              <td className={td}><Link href={`/importaciones/${s.id}`} className="font-medium text-brand-fg hover:underline">IMP-{String(s.number).padStart(4, "0")}</Link></td>
              <td className={td}>{(s.supplier_name as string) ?? "—"}</td><td className={td}>{(s.reference as string) ?? "—"}</td>
              <td className={td}><span className="chip">{STATUS_LABEL[s.status as string] ?? (s.status as string)}</span></td>
              <td className={td}>{dt(s.eta_date)}</td>
              <td className={`${td} text-right`}>{Number(s.fob_total).toLocaleString("es-AR", { maximumFractionDigits: 0 })} {s.currency_code as string}</td>
              <td className={`${td} text-right`}>{ars(s.costs_ars)}</td>
            </tr>))}
            {(data ?? []).length === 0 && <tr><td colSpan={7} className={`${td} text-muted`}>Todavía no hay importaciones. Creá la primera con “Nueva importación”.</td></tr>}
          </tbody>
        </TableShell>
      )}
    </div>
  );
}
