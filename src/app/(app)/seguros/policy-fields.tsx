import { Area, Card, Field, Pick } from "@/shared/ui/edit-form";
import { WORKFLOW } from "@/modules/seguros/constants";

type V = Record<string, string | number | null | undefined>;
export function PolicyFields({ v, insurers, places }: { v: V; insurers: [string, string][]; places: [string, string][] }) {
  return (
    <>
      <Card title="Obra y aseguradora">
        <Pick name="insurer_id" label="Aseguradora" value={v.insurer_id as string} options={insurers} />
        <Pick name="workflow" label="Estado del trámite" value={(v.workflow as string) ?? "solicitada"} options={WORKFLOW} />
        <Field name="site_name" label="Obra" value={v.site_name} />
        <Field name="location" label="Ubicación / dirección" value={v.location} />
        <Pick name="place_id" label="Barrio o titular de obra" value={v.place_id as string} options={places} empty="Sin barrio" />
        <Field name="architect_text" label="Arquitecto de ALPA" value={v.architect_text} />
      </Card>
      <Card title="Vigencia y cobertura">
        <Field name="valid_from" label="Desde" type="date" value={v.valid_from} />
        <Field name="valid_to" label="Hasta" type="date" value={v.valid_to} />
        <Field name="sum_insured_per_person" label="Suma asegurada por persona ($)" value={v.sum_insured_per_person} hint="Ejemplo: Nordelta pide 50000000." />
        <Field name="medical_sum" label="Gastos médicos ($)" value={v.medical_sum} />
        <Field name="activity" label="Actividad" value={v.activity} />
        <Field name="coverage_scope" label="Alcance de la cobertura" value={v.coverage_scope} />
        <Field name="legacy_persons" label="Cantidad de personas (si no cargás la nómina)" value={v.legacy_persons} />
      </Card>
      <Card title="Póliza y pago">
        <Field name="policy_number" label="Número de póliza" value={v.policy_number} />
        <Field name="endorsement" label="Endoso" value={v.endorsement} />
        <Field name="premium_total" label="Premio total ($)" value={v.premium_total} />
        <Field name="payment_due" label="Vence el pago" type="date" value={v.payment_due} />
        <Field name="paid_on" label="Pagada el" type="date" value={v.paid_on} />
        <Area name="notes" label="Notas" value={v.notes as string} />
      </Card>
    </>
  );
}
