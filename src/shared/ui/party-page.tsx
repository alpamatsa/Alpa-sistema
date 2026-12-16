import Link from "next/link";
import { getMyPermissions } from "@/shared/lib/permissions";
import { PARTY_FILTERS, listParties, partyOptions, readPartyFilters, type PartyRow } from "@/shared/lib/party-list";
import type { PickerColumn } from "@/shared/ui/column-picker";
import { FilterPanel, SelectF, TextF } from "@/shared/ui/filter-kit";
import { ErrorBox, ListHeader, Missing, Pagination, TableShell, pageFrom, td, th } from "@/shared/ui/list-kit";

type SP = Record<string, string | string[] | undefined>;
const IVA: Record<string, string> = {
  responsable_inscripto: "Resp. Inscripto", monotributo: "Monotributo", exento: "Exento",
  consumidor_final: "Cons. Final", no_alcanzado: "No alcanzado",
};
const PROVINCIAS = ["Buenos Aires", "C.A.B.A.", "Catamarca", "Chaco", "Chubut", "Córdoba", "Corrientes", "Entre Ríos", "Formosa", "Jujuy", "La Pampa", "La Rioja", "Mendoza", "Misiones", "Neuquén", "Río Negro", "Salta", "San Juan", "San Luis", "Santa Cruz", "Santa Fe", "Santiago del Estero", "Tierra del Fuego", "Tucumán"];
const FALTA: [string, string][] = [["any", "Cualquier dato"], ["cuit", "CUIT"], ["condicion_iva", "Condición de IVA"], ["email", "Email"], ["telefono", "Teléfono"], ["contacto", "Contacto"], ["direccion", "Dirección"], ["categoria", "Categoría"]];
const fmtCuit = (c: unknown) => (typeof c === "string" && c.length === 11 ? `${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}` : "—");
const dash = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
const fecha = (v: unknown) => (typeof v === "string" ? v.slice(0, 10).split("-").reverse().join("/") : "—");
const clip = (v: unknown, w = "max-w-xs") => <div className={`${w} truncate`} title={String(v ?? "")}>{dash(v)}</div>;

type Col = PickerColumn & { cell: (r: PartyRow, kind: "customer" | "supplier") => React.ReactNode; only?: "supplier" | "customer" };
const COLS: Col[] = [
  { key: "codigo", label: "Código", cell: (r, k) => <span className="font-mono text-xs">{dash(k === "customer" ? r.customer_code : r.supplier_code)}</span> },
  { key: "nombre", label: "Nombre", cell: (r, k) => <><Link href={`/${k === "customer" ? "clientes" : "proveedores"}/${r.party_id}`} className="font-medium text-brand hover:underline">{String(r.name)}</Link>{r.party_type === "company" && <span className="ml-2 text-xs text-muted">empresa</span>}</> },
  { key: "cuit", label: "CUIT", cell: (r) => fmtCuit(r.cuit) },
  { key: "iva", label: "IVA", cell: (r) => (r.vat_condition ? IVA[String(r.vat_condition)] ?? String(r.vat_condition) : "—") },
  { key: "rubros", label: "Rubros", only: "supplier", cell: (r) => { const x = r.rubros as string[]; return x?.length ? x.join(", ") : dash(r.category_name); } },
  { key: "contactos", label: "Contactos", cell: (r) => String(r.contacts) },
  { key: "contacto", label: "Contacto principal", hidden: true, cell: (r) => dash(r.contact_name) },
  { key: "cargo", label: "Cargo", hidden: true, cell: (r) => dash(r.contact_position) },
  { key: "email", label: "Email", hidden: true, cell: (r) => clip(r.contact_email) },
  { key: "tel", label: "Teléfono", hidden: true, cell: (r) => dash(r.contact_phone) },
  { key: "cel", label: "Celular", hidden: true, cell: (r) => dash(r.contact_mobile) },
  { key: "domicilio", label: "Domicilio", hidden: true, cell: (r) => clip(r.street) },
  { key: "localidad", label: "Localidad", hidden: true, cell: (r) => dash(r.locality) },
  { key: "provincia", label: "Provincia", hidden: true, cell: (r) => dash(r.province) },
  { key: "cp", label: "Código postal", hidden: true, cell: (r) => dash(r.postal_code) },
  { key: "domicilios", label: "Domicilios", hidden: true, cell: (r) => String(r.addresses) },
  { key: "razon", label: "Razón social", hidden: true, cell: (r) => clip(r.legal_name) },
  { key: "dni", label: "DNI", hidden: true, cell: (r) => dash(r.dni) },
  { key: "web", label: "Sitio web", hidden: true, cell: (r) => clip(r.website) },
  { key: "plazo", label: "Plazo de pago", hidden: true, cell: (r, k) => (k === "customer" ? (r.payment_terms_days == null ? "—" : `${r.payment_terms_days} días`) : dash(r.payment_terms)) },
  { key: "entrega", label: "Demora de entrega", hidden: true, only: "supplier", cell: (r) => (r.lead_time_days == null ? "—" : `${r.lead_time_days} días`) },
  { key: "notas", label: "Notas", hidden: true, cell: (r) => clip(r.party_notes ?? r.profile_notes) },
  { key: "activo", label: "Activo", hidden: true, cell: (r) => (r.is_active ? "Sí" : "No") },
  { key: "alta", label: "Fecha de alta", hidden: true, cell: (r) => fecha(r.created_at) },
  { key: "faltan", label: "A confirmar", cell: (r) => <Missing items={r.missing as string[] | null} /> },
];

export async function PartyPage({ kind, searchParams }: { kind: "customer" | "supplier"; searchParams: SP }) {
  const f = readPartyFilters(searchParams);
  const page = pageFrom(searchParams.page);
  const isSup = kind === "supplier";
  const canCreate = (await getMyPermissions()).has(isSup ? "suppliers.create" : "customers.create");
  const [{ rows, total, error }, opt] = await Promise.all([listParties(kind, f, page), partyOptions(kind)]);
  const cols = COLS.filter((c) => !c.only || c.only === kind);
  const active = PARTY_FILTERS.some((k) => f[k]);
  const tableId = isSup ? "tabla-proveedores" : "tabla-clientes";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <ListHeader title={isSup ? "Proveedores" : "Clientes"} total={error ? null : total}
        subtitle={`Datos importados de Contagram. Tocá un nombre para ver o editar la ficha. "A confirmar" marca lo que todavía falta completar${isSup ? "" : " (en clientes es normal: el archivo de origen casi no trae CUIT, email ni teléfono)"}.`} />
        {canCreate && <Link href={isSup ? "/proveedores/nuevo" : "/clientes/nuevo"} className="btn-primary">{isSup ? "Nuevo proveedor" : "Nuevo cliente"}</Link>}
      </div>
      <FilterPanel exportList={isSup ? "proveedores" : "clientes"} active={active} tableId={tableId} columns={cols.map(({ key, label, hidden }) => ({ key, label, hidden }))}>
        <TextF name="q" title="Búsqueda general" value={f.q} placeholder="Nombre, código o CUIT" />
        <TextF name="codigo" title="Código" value={f.codigo} placeholder={isSup ? "PRV-0001" : "CLI-00001"} />
        <TextF name="cuit" title="CUIT" value={f.cuit} placeholder="Solo números" />
        <SelectF name="tipo" title="Tipo" value={f.tipo} options={[["person", "Persona"], ["company", "Empresa"]]} />
        <SelectF name="iva" title="Condición de IVA" value={f.iva} options={Object.entries(IVA)} />
        <SelectF name="prov" title="Provincia" value={f.prov} options={PROVINCIAS} />
        <TextF name="loc" title="Localidad" value={f.loc} placeholder="Contiene…" />
        <TextF name="contacto" title="Contacto, email o teléfono" value={f.contacto} placeholder="Contiene…" />
        {isSup && <SelectF name="rubro" title="Rubro" value={f.rubro} options={opt.rubros} />}
        {isSup && <SelectF name="cat" title="Categoría" value={f.cat} options={opt.cats} />}
        <SelectF name="falta" title="Datos a confirmar" value={f.falta} options={FALTA} all="Sin filtrar" />
      </FilterPanel>
      {error ? <ErrorBox message={error} /> : rows.length === 0 ? (
        <p className="text-sm text-muted">No hay resultados con esos filtros.</p>
      ) : (
        <TableShell id={tableId}>
          <thead><tr className="border-b border-line">
            {cols.map((c) => <th key={c.key} data-col={c.key} className={`${th} whitespace-nowrap`}>{c.label}</th>)}
          </tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={String(r.party_id)} className="border-b border-line last:border-0">
              {cols.map((c) => <td key={c.key} data-col={c.key} className={`${td} whitespace-nowrap`}>{c.cell(r, kind)}</td>)}
            </tr>))}</tbody>
        </TableShell>
      )}
      <Pagination page={page} total={total} params={Object.fromEntries(PARTY_FILTERS.map((k) => [k, f[k]]))} />
    </div>
  );
}
