"use client";

import { requestPolicyAction } from "@/modules/seguros/actions";
import { Area, Card, EditForm, Field, Pick } from "@/shared/ui/edit-form";
import { WorkerPicker, type PickWorker } from "@/shared/ui/worker-picker";

export function RequestForm({ insurers, places, workers }: { insurers: [string, string][]; places: [string, string][]; workers: PickWorker[] }) {
  return (
    <EditForm action={requestPolicyAction} backHref="/seguros" submitLabel="Guardar y ver mensaje">
      <Card title="Obra y fechas">
        <Field name="site_name" label="Obra" />
        <Field name="location" label="Ubicación / dirección" />
        <Pick name="place_id" label="Barrio o titular de obra" options={places} empty="Sin barrio" />
        <Field name="architect_text" label="Arquitecto de ALPA" />
        <Field name="valid_from" label="Desde" type="date" />
        <Field name="valid_to" label="Hasta" type="date" />
      </Card>
      <Card title="Cobertura">
        <Pick name="insurer_id" label="Aseguradora" options={insurers} />
        <Field name="sum_insured_per_person" label="Suma asegurada por persona ($)" value={50000000} hint="Ejemplo: Nordelta pide 50000000." />
        <Area name="notes" label="Otros datos para el pedido" />
      </Card>
      <Card title="Personas">
        <WorkerPicker workers={workers} />
      </Card>
    </EditForm>
  );
}
