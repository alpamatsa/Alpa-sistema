import Link from "next/link";
import { createClient } from "@/shared/lib/supabase/server";
import type { PickerColumn } from "@/shared/ui/column-picker";
import { FilterPanel, SelectF, TextF, unique } from "@/shared/ui/filter-kit";
import { ErrorBox, ListHeader, Missing, PAGE_SIZE, Pagination, TableShell, cleanQuery, pageFrom, td, th } from "@/shared/ui/list-kit";

type Row = Record<string, string | number | boolean | string[] | null>;
const FIELDS = ["q", "codigo", "estado", "tipo", "prov", "cat", "marca", "falta"] as const;
const STATUS: Record<string, string> = { active: "Activo", inactive: "Inactivo", review: "Por revisar" };
const KIND: Record<string, string> = { product: "Producto", service: "Servicio" };
const FALTA: [string, string][] = [["any", "Cualquier dato"], ["peso", "Peso"], ["largo", "Medidas (largo)"], ["marca", "Marca"], ["proveedor", "Proveedor"], ["categoria", "Categoría"]];
const unit = (v: unknown, u: string) => (v === null || v === undefined ? "—" : `${Number(v).toLocaleString("es-AR")} ${u}`);
const dash = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
const clip = (v: unknown) => <div className="max-w-xs truncate" title={String(v ?? "")}>{dash(v)}</div>;
const pct = (v: unknown) => (v === null || v === undefined ? "—" : `${Number(v).toLocaleString("es-AR")} %`);

const COLS: (PickerColumn & { cell: (r: Row) => React.ReactNode })[] = [
  { key: "codigo", label: "Código", cell: (r) => <span className="font-mono text-xs">{String(r.code)}</span> },
  { key: "nombre", label: "Nombre", cell: (r) => <><Link href={`/productos/${r.variant_id}`} className="font-medium text-brand hover:underline">{String(r.name)}</Link>{r.kind === "service" && <span className="ml-2 text-xs text-muted">servicio</span>}</> },
  { key: "estado", label: "Estado", cell: (r) => STATUS[String(r.status)] ?? String(r.status) },
  { key: "proveedor", label: "Proveedor", cell: (r) => dash(r.supplier_name) },
  { key: "largo", label: "Largo", cell: (r) => unit(r.length_mm, "mm") },
  { key: "ancho", label: "Ancho", cell: (r) => unit(r.width_mm, "mm") },
  { key: "espesor", label: "Espesor", cell: (r) => unit(r.thickness_mm, "mm") },
  { key: "peso", label: "Peso", cell: (r) => unit(r.weight_kg, "kg") },
  { key: "categoria", label: "Categoría", hidden: true, cell: (r) => dash(r.category_name) },
  { key: "marca", label: "Marca", hidden: true, cell: (r) => dash(r.brand_name) },
  { key: "tipo", label: "Tipo", hidden: true, cell: (r) => KIND[String(r.kind)] ?? String(r.kind) },
  { key: "producto", label: "Producto base", hidden: true, cell: (r) => <>{dash(r.product_code)} {r.product_name !== r.name ? <span className="text-muted">· {dash(r.product_name)}</span> : null}</> },
  { key: "color", label: "Color", hidden: true, cell: (r) => dash(r.color) },
  { key: "calidad", label: "Calidad", hidden: true, cell: (r) => dash(r.quality) },
  { key: "terminacion", label: "Terminación", hidden: true, cell: (r) => dash(r.finish) },
  { key: "skuprov", label: "Código del proveedor", hidden: true, cell: (r) => dash(r.supplier_sku) },
  { key: "barras", label: "Código de barras", hidden: true, cell: (r) => dash(r.barcode) },
  { key: "descripcion", label: "Descripción", hidden: true, cell: (r) => clip(r.description) },
  { key: "baseperso", label: "Peso por", hidden: true, cell: (r) => dash(r.weight_basis) },
  { key: "pzm2", label: "Piezas por m²", hidden: true, cell: (r) => dash(r.pieces_per_m2) },
  { key: "pzcaja", label: "Piezas por caja", hidden: true, cell: (r) => dash(r.pieces_per_box) },
  { key: "m2caja", label: "m² por caja", hidden: true, cell: (r) => dash(r.m2_per_box) },
  { key: "ustock", label: "Unidad de stock", hidden: true, cell: (r) => dash(r.stock_unit) },
  { key: "uventa", label: "Unidad de venta", hidden: true, cell: (r) => dash(r.sale_unit) },
  { key: "ucompra", label: "Unidad de compra", hidden: true, cell: (r) => dash(r.purchase_unit) },
  { key: "ivav", label: "IVA venta", hidden: true, cell: (r) => pct(r.vat_sale_rate) },
  { key: "ivac", label: "IVA compra", hidden: true, cell: (r) => pct(r.vat_purchase_rate) },
  { key: "alta", label: "Fecha de alta", hidden: true, cell: (r) => (typeof r.created_at === "string" ? r.created_at.slice(0, 10).split("-").reverse().join("/") : "—") },
  { key: "faltan", label: "A confirmar", cell: (r) => <Missing items={r.missing as string[] | null} /> },
];

export default async function ProductosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const f = Object.fromEntries(FIELDS.map((k) => [k, cleanQuery(sp[k])])) as Record<(typeof FIELDS)[number], string>;
  if (!STATUS[f.estado]) f.estado = "";
  if (!KIND[f.tipo]) f.tipo = "";
  const page = pageFrom(sp.page);
  const from = (page - 1) * PAGE_SIZE;
  const active = FIELDS.some((k) => f[k]);

  const supabase = await createClient();
  let query = supabase.from("v_product_list").select("*", { count: "exact" }).order("code").range(from, from + PAGE_SIZE - 1);
  if (f.q) query = query.or(`name.ilike.%${f.q}%,code.ilike.%${f.q}%,product_name.ilike.%${f.q}%,supplier_sku.ilike.%${f.q}%,barcode.ilike.%${f.q}%`);
  if (f.codigo) query = query.ilike("code", `%${f.codigo}%`);
  if (f.estado) query = query.eq("status", f.estado);
  if (f.tipo) query = query.eq("kind", f.tipo);
  if (f.prov) query = query.ilike("supplier_name", `%${f.prov}%`);
  if (f.cat) query = query.eq("category_name", f.cat);
  if (f.marca) query = query.eq("brand_name", f.marca);
  if (f.falta === "any") query = query.not("missing", "eq", "{}");
  else if (f.falta) query = query.contains("missing", [f.falta]);

  const [{ data, count, error }, { data: opt }] = await Promise.all([
    query, supabase.from("v_product_list").select("category_name,brand_name").limit(1000),
  ]);
  const rows = (data ?? []) as Row[];
  const cats = unique((opt ?? []).map((o) => o.category_name as string | null));
  const brands = unique((opt ?? []).map((o) => o.brand_name as string | null));

  return (
    <div className="space-y-5">
      <ListHeader title="Productos" total={error ? null : count ?? 0}
        subtitle="Variantes importadas de Contagram. Tocá un nombre para ver o editar la ficha. Las medidas y el peso en blanco quedan “a confirmar”: no se inventaron. Los conflictos entre Contagram y logística están anotados en la importación y todavía no se resolvieron." />
      <FilterPanel exportList="productos" active={active} tableId="tabla-productos" columns={COLS.map(({ key, label, hidden }) => ({ key, label, hidden }))}>
        <TextF name="q" title="Búsqueda general" value={f.q} placeholder="Nombre, código o código de barras" />
        <TextF name="codigo" title="Código" value={f.codigo} placeholder="2024-0001" />
        <SelectF name="estado" title="Estado" value={f.estado} options={Object.entries(STATUS)} />
        <SelectF name="tipo" title="Tipo" value={f.tipo} options={Object.entries(KIND)} />
        <TextF name="prov" title="Proveedor" value={f.prov} placeholder="Nombre" />
        <SelectF name="cat" title="Categoría" value={f.cat} options={cats} />
        <SelectF name="marca" title="Marca" value={f.marca} options={brands} />
        <SelectF name="falta" title="Datos a confirmar" value={f.falta} options={FALTA} all="Sin filtrar" />
      </FilterPanel>
      {error ? <ErrorBox message={error.message} /> : rows.length === 0 ? <p className="text-sm text-muted">No hay productos con esos filtros.</p> : (
        <TableShell id="tabla-productos">
          <thead><tr className="border-b border-line">
            {COLS.map((c) => <th key={c.key} data-col={c.key} className={`${th} whitespace-nowrap`}>{c.label}</th>)}
          </tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={String(r.variant_id)} className="border-b border-line last:border-0">
              {COLS.map((c) => <td key={c.key} data-col={c.key} className={`${td} whitespace-nowrap`}>{c.cell(r)}</td>)}
            </tr>))}</tbody>
        </TableShell>
      )}
      <Pagination page={page} total={count ?? 0} params={Object.fromEntries(FIELDS.map((k) => [k, f[k]]))} />
    </div>
  );
}
