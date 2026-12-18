"use client";

import { savePlaceAction } from "@/modules/seguros/actions";
import { Area, Card, Check, EditForm, Field } from "@/shared/ui/edit-form";

type P = { id?: string; name?: string; cuit?: string | null; min_sum_insured?: number | string | null; requirements?: string | null; requires_no_repeat?: boolean };
export function PlaceForm({ p, canEdit }: { p?: P; canEdit: boolean }) {
  if (!canEdit) return null;
  return (
    <EditForm action={savePlaceAction.bind(null, p?.id ?? null)} backHref="/seguros" submitLabel={p?.id ? "Guardar barrio" : "Agregar barrio"}>
      <Card title={p?.id ? p.name ?? "Barrio" : "Agregar barrio"}>
        <Field name="name" label="Nombre del barrio" value={p?.name} />
        <Field name="cuit" label="CUIT del barrio" value={p?.cuit} hint="Es el que va en la cláusula de no repetición." />
        <Field name="min_sum_insured" label="Suma mínima por persona ($)" value={p?.min_sum_insured ? Number(p.min_sum_insured) : ""} />
        <Check name="requires_no_repeat" label="Pide cláusula de no repetición" checked={!!p?.requires_no_repeat} />
        <Area name="requirements" label="Qué más piden (libre de deuda, monotributo, antecedentes…)" value={p?.requirements} />
      </Card>
    </EditForm>
  );
}
