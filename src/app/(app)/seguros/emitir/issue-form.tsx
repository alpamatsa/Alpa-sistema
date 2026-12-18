"use client";

import { useState } from "react";
import { issuePolicyAction } from "@/modules/seguros/actions";
import { Card, EditForm, Field, Pick } from "@/shared/ui/edit-form";

export type Pending = { id: string; label: string; insurer_id: string; valid_from: string; valid_to: string; activity: string | null };

export function IssueForm({ pending, insurers, initial }: { pending: Pending[]; insurers: [string, string][]; initial: string }) {
  const [id, setId] = useState(initial);
  const cur = pending.find((p) => p.id === id) ?? pending[0];
  return (
    <EditForm action={issuePolicyAction} backHref="/seguros" submitLabel="Crear seguro">
      <Card title="Solicitud que se emitió">
        <label className="block space-y-1.5 text-sm font-medium sm:col-span-2">Solicitud
          <select name="request_id" value={cur.id} onChange={(e) => setId(e.target.value)} className="field w-full font-normal">
            {pending.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
      </Card>
      {/* key: al cambiar de solicitud se vuelven a cargar los valores sugeridos */}
      <div key={cur.id} className="space-y-5">
        <Card title="Datos de la póliza">
          <Pick name="insurer_id" label="Aseguradora" value={cur.insurer_id} options={insurers} />
          <Field name="policy_number" label="Número de póliza" />
          <Field name="endorsement" label="Endoso" />
          <Field name="valid_from" label="Desde" type="date" value={cur.valid_from} />
          <Field name="valid_to" label="Hasta" type="date" value={cur.valid_to} />
          <Field name="premium_total" label="Premio total ($)" />
          <Field name="payment_due" label="Vence el pago" type="date" />
          <Field name="paid_on" label="Pagada el" type="date" />
          <Field name="medical_sum" label="Gastos médicos ($)" />
          <Field name="activity" label="Actividad" value={cur.activity} />
          <Field name="coverage_scope" label="Alcance de la cobertura" wide />
        </Card>
      </div>
      <Card title="PDF del seguro">
        <label className="block space-y-1.5 text-sm font-medium sm:col-span-2">Archivo (PDF, JPG o PNG, hasta 4 MB)
          <input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/*" required className="field w-full font-normal" />
        </label>
      </Card>
    </EditForm>
  );
}
