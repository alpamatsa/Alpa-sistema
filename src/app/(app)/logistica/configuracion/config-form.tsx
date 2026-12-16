"use client";

import { saveConfigAction } from "@/modules/logistics/actions";
import { EditForm } from "@/shared/ui/edit-form";

export function ConfigForm({ rows, canEdit }: { rows: { key: string; value: string | null; description: string | null }[]; canEdit: boolean }) {
  return (
    <EditForm action={saveConfigAction} backHref="/logistica" submitLabel="Guardar parámetros">
      <div className="grid gap-4 sm:grid-cols-2">
        {rows.map((r) => (
          <label key={r.key} className="block space-y-1.5 text-sm font-medium">
            <span className="font-mono text-xs">{r.key}</span>
            <input name={`c_${r.key}`} defaultValue={r.value ?? ""} disabled={!canEdit} className="field w-full font-normal" />
            {r.description && <span className="block text-xs font-normal text-muted">{r.description}</span>}
          </label>
        ))}
      </div>
    </EditForm>
  );
}
