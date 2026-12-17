import { Area, Card, Field, Pick } from "@/shared/ui/edit-form";
import { SupplierPick } from "@/shared/ui/supplier-pick";

export type ShipmentValues = Record<string, string | number | null | undefined>;

export function ShipmentFields({ v }: { v: ShipmentValues }) {
  return (
    <Card title="Datos de la importación">
      <SupplierPick initialId={(v.supplier_id as string) ?? null} initialName={(v.supplier_name as string) ?? (v.supplier_name_text as string) ?? null} />
      <Field name="reference" label="Referencia (pedido o factura del proveedor)" value={v.reference} />
      <Field name="incoterm" label="Incoterm (FOB, CIF…)" value={v.incoterm} />
      <Pick name="currency_code" label="Moneda de la mercadería" value={(v.currency_code as string) ?? "USD"} options={[["USD", "Dólares (USD)"], ["CNY", "Yuanes (CNY)"], ["EUR", "Euros (EUR)"], ["ARS", "Pesos (ARS)"]]} />
      <Field name="exchange_rate" label="Tipo de cambio de la mercadería" value={v.exchange_rate} hint="Pesos por unidad de moneda, al nacionalizar. Hasta cargarlo no se calcula el costo final." />
      <Field name="exchange_rate_source" label="Fuente del tipo de cambio" value={v.exchange_rate_source} />
      <Field name="container_text" label="Contenedor / BL" value={v.container_text} />
      <Field name="order_date" label="Fecha del pedido" type="date" value={v.order_date} />
      <Field name="ship_date" label="Fecha de embarque" type="date" value={v.ship_date} />
      <Field name="eta_date" label="Llegada estimada" type="date" value={v.eta_date} />
      <Field name="arrival_date" label="Llegada al depósito" type="date" value={v.arrival_date} />
      <Area name="notes" label="Notas" value={v.notes as string | null} />
    </Card>
  );
}
