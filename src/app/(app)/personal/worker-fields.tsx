import { COVERAGE } from "@/modules/seguros/constants";
import { Area, Card, Check, Field, Pick } from "@/shared/ui/edit-form";

type V = Record<string, string | number | boolean | null | undefined>;
export function WorkerFields({ v, teams, edit }: { v: V; teams: [string, string][]; edit?: boolean }) {
  return (
    <>
      <Card title="Datos personales">
        <Field name="first_name" label="Nombre" value={v.first_name as string} />
        <Field name="last_name" label="Apellido" value={v.last_name as string} />
        <Field name="dni" label="DNI" value={v.dni as string} />
        <Field name="cuit" label="CUIT" value={v.cuit as string} hint="11 dígitos, con o sin guiones." />
        <Field name="birth_date" label="Fecha de nacimiento" type="date" value={v.birth_date as string} />
      </Card>
      <Card title="Trabajo y cobertura">
        <Pick name="team_id" label="Equipo" value={v.team_id as string} options={teams} empty="Sin equipo" />
        <Field name="job_text" label="Tarea (chofer, ayudante…)" value={v.job_text as string} />
        <Pick name="coverage" label="Tipo de cobertura" value={(v.coverage as string) ?? "ap"} options={COVERAGE} />
        {edit && <Check name="is_active" label="Está activo" checked={v.is_active !== false} />}
        <Area name="notes" label="Notas" value={v.notes as string} />
      </Card>
    </>
  );
}
