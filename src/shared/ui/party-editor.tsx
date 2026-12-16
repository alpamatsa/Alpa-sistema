import Link from "next/link";
import { notFound } from "next/navigation";
import { createPartyAction, updatePartyAction } from "@/modules/parties/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { Area, Card, Check, EditForm, Field, Pick } from "@/shared/ui/edit-form";

const IVA: [string, string][] = [["responsable_inscripto", "Responsable inscripto"], ["monotributo", "Monotributo"], ["exento", "Exento"], ["consumidor_final", "Consumidor final"], ["no_alcanzado", "No alcanzado"]];
const PROVINCIAS = ["Buenos Aires", "C.A.B.A.", "Catamarca", "Chaco", "Chubut", "Córdoba", "Corrientes", "Entre Ríos", "Formosa", "Jujuy", "La Pampa", "La Rioja", "Mendoza", "Misiones", "Neuquén", "Río Negro", "Salta", "San Juan", "San Luis", "Santa Cruz", "Santa Fe", "Santiago del Estero", "Tierra del Fuego", "Tucumán"];

export async function PartyEditor({ kind, id }: { kind: "customer" | "supplier"; id?: string }) {
  if (id !== undefined && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const mod = kind === "customer" ? "customers" : "suppliers";
  const perms = await getMyPermissions();
  if (!perms.has(`${mod}.read`)) notFound();
  const creating = id === undefined;
  const canEdit = perms.has(creating ? `${mod}.create` : `${mod}.update`);
  const supabase = await createClient();
  const [{ data: p }, { data: c }, { data: a }, { data: prof }] = creating ? [{ data: {} as Record<string, never> }, { data: null }, { data: null }, { data: { code: "" } }] : await Promise.all([
    supabase.from("parties").select("*").eq("id", id!).maybeSingle(),
    supabase.from("party_contacts").select("*").eq("party_id", id!).eq("is_primary", true).is("deleted_at", null).limit(1).maybeSingle(),
    supabase.from("party_addresses").select("*").eq("party_id", id!).eq("is_primary", true).limit(1).maybeSingle(),
    supabase.from(kind === "customer" ? "customer_profiles" : "supplier_profiles").select("code").eq("party_id", id!).maybeSingle(),
  ]);
  if (!p || !prof) notFound();
  const back = kind === "customer" ? "/clientes" : "/proveedores";
  if (creating && !canEdit) {
    return <div className="space-y-3"><h1 className="text-[1.75rem] font-semibold tracking-tight">Nuevo {kind === "customer" ? "cliente" : "proveedor"}</h1>
      <p className="text-sm text-muted">Tu usuario no tiene permiso para crear. Pedíselo al administrador.</p><Link href={kind === "customer" ? "/clientes" : "/proveedores"} className="btn-ghost inline-flex">Volver a la lista</Link></div>;
  }
  const provOpts = [...new Set([...(a?.province ? [a.province as string] : []), ...PROVINCIAS])].map((x) => [x, x] as [string, string]);

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href={back} className="text-sm text-muted hover:underline">{kind === "customer" ? "Clientes" : "Proveedores"}</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">{creating ? `Nuevo ${kind === "customer" ? "cliente" : "proveedor"}` : p.name} {!creating && <span className="font-mono text-base font-normal text-muted">{prof.code}</span>}</h1>
        {!creating && !canEdit && <p className="text-sm text-muted">Tu usuario puede ver esta ficha pero no editarla.</p>}
      </header>
      <EditForm action={creating ? createPartyAction.bind(null, kind) : updatePartyAction.bind(null, kind, id)} backHref={back} submitLabel={creating ? "Crear" : "Guardar cambios"}>
        <fieldset disabled={!canEdit} className="space-y-5">
          <Card title="Datos generales">
            <Field name="name" label="Nombre" value={p.name} wide />
            <Pick name="party_type" label="Tipo" value={p.party_type} options={[["person", "Persona"], ["company", "Empresa"]]} />
            <Field name="legal_name" label="Razón social" value={p.legal_name} />
            <Field name="cuit" label="CUIT" value={p.cuit} hint="Solo números, 11 dígitos." />
            <Field name="dni" label="DNI" value={p.dni} />
            <Pick name="vat_condition" label="Condición de IVA" value={p.vat_condition} options={IVA} empty="A confirmar" />
            <Field name="website" label="Sitio web" value={p.website} />
            <Area name="notes" label="Notas" value={p.notes} />
            {!creating && <Check name="is_active" label="Activo" checked={p.is_active !== false} />}
          </Card>
          <Card title="Contacto principal">
            <Field name="c_name" label="Nombre" value={c?.name} />
            <Field name="c_position" label="Cargo" value={c?.position} />
            <Field name="c_email" label="Email" value={c?.email} type="email" />
            <Field name="c_phone" label="Teléfono" value={c?.phone} />
            <Field name="c_mobile" label="Celular" value={c?.mobile} />
          </Card>
          <Card title="Domicilio principal">
            <Field name="a_street" label="Calle y número" value={a?.street} wide />
            <Field name="a_locality" label="Localidad" value={a?.locality} />
            <Pick name="a_province" label="Provincia" value={a?.province} options={provOpts} empty="A confirmar" />
            <Field name="a_postal_code" label="Código postal" value={a?.postal_code} />
          </Card>
        </fieldset>
      </EditForm>
    </div>
  );
}
