import Link from "next/link";
import { getMyPermissions } from "@/shared/lib/permissions";
import { SaleForm } from "./sale-form";

export default async function NuevaVentaPage() {
  if (!(await getMyPermissions()).has("sales.create")) {
    return (
      <div className="space-y-3">
        <h1 className="text-[1.75rem] font-semibold tracking-tight">Nueva venta</h1>
        <p className="text-sm text-muted">Tu usuario no tiene permiso para crear ventas. Pedíselo al administrador.</p>
        <Link href="/ventas" className="btn-ghost inline-flex">Volver a ventas</Link>
      </div>
    );
  }
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Nueva venta</h1>
        <p className="max-w-3xl text-sm text-muted">Elegí el cliente y agregá los productos de la lista. El neto y el total con IVA se calculan solos. Todavía no descuenta stock ni guarda el costo.</p>
      </header>
      <SaleForm today={today} />
    </div>
  );
}
