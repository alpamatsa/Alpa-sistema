"use client";

import { useState } from "react";
import Link from "next/link";
import { requestPolicyAction } from "@/modules/seguros/actions";
import { Area, Card, EditForm, Field, Pick } from "@/shared/ui/edit-form";
import { WorkerPicker, type PickWorker } from "@/shared/ui/worker-picker";

export function RequestForm({ insurers, places, workers }: { insurers: [string, string][]; places: [string, string, number | null][]; workers: PickWorker[] }) {
  const [sum, setSum] = useState("50000000");
  return (
    <EditForm action={requestPolicyAction} backHref="/seguros" submitLabel="Guardar y ver mensaje">
      <Card title="Obra y fechas">
        <Field name="site_name" label="Obra" />
        <Field name="location" label="Ubicación / dirección" />
        <label className="block space-y-1.5 text-sm font-medium">Barrio o titular de obra
          <select name="place_id" defaultValue="" onChange={(e) => { const min = places.find((p) => p[0] === e.target.value)?.[2]; if (min) setSum(String(min)); }} className="field w-full font-normal">
            <option value="">Sin barrio</option>
            {places.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <span className="block text-xs font-normal text-muted">¿Falta uno? <Link href="/seguros/barrios" className="text-brand-fg underline">Agregalo en Barrios</Link>. Al elegirlo se completa la suma que pide.</span>
        </label>
        <Field name="architect_text" label="Arquitecto de ALPA" />
        <Field name="valid_from" label="Desde" type="date" />
        <Field name="valid_to" label="Hasta" type="date" />
      </Card>
      <Card title="Cobertura">
        <Pick name="insurer_id" label="Aseguradora" options={insurers} />
        <label className="block space-y-1.5 text-sm font-medium">Suma asegurada por persona ($)<input name="sum_insured_per_person" value={sum} onChange={(e) => setSum(e.target.value)} className="field w-full font-normal" /></label>
        <Area name="notes" label="Otros datos para el pedido" />
      </Card>
      <Card title="Personas">
        <WorkerPicker workers={workers} />
      </Card>
    </EditForm>
  );
}
