import Link from "next/link";
import { notFound } from "next/navigation";
import { createShipmentAction } from "@/modules/imports/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { EditForm } from "@/shared/ui/edit-form";
import { ShipmentFields } from "../shipment-fields";

export default async function NuevaImportacion() {
  if (!(await getMyPermissions()).has("purchases.create")) notFound();
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/importaciones" className="text-sm text-muted hover:underline">Importaciones</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Nueva importación</h1>
        <p className="max-w-3xl text-sm text-muted">Cargá los datos del embarque. Después, en la ficha, sumás los productos y los costos.</p>
      </header>
      <EditForm action={createShipmentAction} backHref="/importaciones" submitLabel="Crear importación"><ShipmentFields v={{}} /></EditForm>
    </div>
  );
}
