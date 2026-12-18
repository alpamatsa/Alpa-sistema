"use client";

import { addScaffoldAction } from "@/modules/seguros/actions";
import { Card, EditForm, Field, Pick } from "@/shared/ui/edit-form";

export function ScaffoldForm() {
  return (
    <EditForm action={addScaffoldAction} backHref="/andamios" submitLabel="Cargar">
      <Card title="Cargar andamios en una obra">
        <Field name="site_name" label="Obra" />
        <Field name="location" label="Ubicación" />
        <Pick name="kind" label="Tipo" value="andamio" options={[["andamio", "Andamio"], ["volquete", "Volquete"]]} />
        <Field name="quantity" label="Cantidad (cuerpos)" hint="Se aceptan medios cuerpos: 1,5." />
        <Field name="from_date" label="Desde" type="date" />
        <Field name="to_date" label="Hasta (estimado)" type="date" />
        <Field name="quote_text" label="Cotización" />
        <Field name="notes" label="Notas" />
      </Card>
    </EditForm>
  );
}
