import { Area, Card, Field, Pick } from "@/shared/ui/edit-form";
import { CustomerPick } from "@/shared/ui/customer-pick";

export type ProjectValues = { title?: string; stage_id?: string; customer_name_text?: string | null; phone?: string | null; address?: string | null; maps_url?: string | null; drive_url?: string | null; installer_team?: string | null; installer_cost?: number | string | null; due_at?: string | null; assignees?: string[]; details?: string | null; labelIds?: string[]; customer_id?: string | null; sale_number?: number | string | null; quote_number?: number | string | null; customer_name?: string | null };

const localDue = (iso?: string | null) => {
  if (!iso) return "";
  const p = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  return p.replace(" ", "T");
};

export function ProjectFields({ v, stages, labels, people = [] }: { v: ProjectValues; stages: [string, string][]; labels: { id: string; name: string }[]; people?: string[] }) {
  const current = v.assignees ?? [];
  const known = [...new Set([...people, ...current])].sort((a, b) => a.localeCompare(b, "es"));
  return (
    <>
      <Card title="Obra">
        <Field name="title" label="Nombre (cliente)" value={v.title} wide />
        <Pick name="stage_id" label="Etapa" value={v.stage_id} options={stages} />
        <Field name="due_at" label="Fecha y hora" type="datetime-local" value={localDue(v.due_at)} hint="Visita, colocación o envío, según la etapa." />
        <fieldset className="sm:col-span-2">
          <legend className="mb-1.5 text-sm font-medium">Tipo de trabajo</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {labels.map((l) => <label key={l.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="label" value={l.id} defaultChecked={v.labelIds?.includes(l.id)} className="h-4 w-4" />{l.name}</label>)}
          </div>
        </fieldset>
        <fieldset className="sm:col-span-2">
          <legend className="mb-1.5 text-sm font-medium">Responsables</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {known.map((n) => <label key={n} className="flex items-center gap-2 text-sm"><input type="checkbox" name="person" value={n} defaultChecked={current.includes(n)} className="h-4 w-4" />{n}</label>)}
          </div>
          <input name="assignees" placeholder="Sumar a otra persona (separá con coma)" className="field mt-2 w-full max-w-md text-sm font-normal" />
        </fieldset>
      </Card>
      <Card title="Datos de contacto y ubicación">
        <CustomerPick name="customer_id" initialId={v.customer_id ?? null} initialName={v.customer_name ?? v.customer_name_text ?? null} />
        <Field name="customer_name_text" label="Cliente (texto libre, si no está cargado)" value={v.customer_name_text} />
        <Field name="sale_number" label="Venta N°" value={v.sale_number ?? ""} hint="Número de la venta vinculada (opcional)." />
        <Field name="quote_number" label="Presupuesto N°" value={v.quote_number ?? ""} hint="Número del presupuesto vinculado (opcional)." />
        <Field name="phone" label="Teléfono" value={v.phone} />
        <Field name="address" label="Dirección" value={v.address} wide />
        <Field name="maps_url" label="Link de Google Maps" value={v.maps_url} />
        <Field name="drive_url" label="Link de la carpeta (Drive)" value={v.drive_url} />
      </Card>
      <Card title="Colocación">
        <Field name="installer_team" label="Equipo de colocación" value={v.installer_team} wide />
        <Field name="installer_cost" label="Costo acordado con el colocador ($)" value={v.installer_cost ?? ""} />
        <Area name="details" label="Detalles de la obra (visita, color, envío, acceso, andamios, compra…)" value={v.details} />
      </Card>
    </>
  );
}
