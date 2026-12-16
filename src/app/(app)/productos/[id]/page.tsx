import Link from "next/link";
import { notFound } from "next/navigation";
import { updateProductAction } from "@/modules/products/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { Area, Card, EditForm, Field, Pick } from "@/shared/ui/edit-form";

const VAT_LABEL: Record<string, string> = { iva_21: "21 %", iva_10_5: "10,5 %", iva_27: "27 %", iva_5: "5 %", iva_2_5: "2,5 %", exento: "Exento", no_gravado: "No gravado" };

export default async function ProductoFicha({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("products.read")) notFound();
  const canEdit = perms.has("products.update");
  const supabase = await createClient();
  const { data: v } = await supabase.from("product_variants").select("*, products(*)").eq("id", id).maybeSingle();
  if (!v) notFound();
  const p = v.products as Record<string, string | number | null>;
  const [{ data: cats }, { data: brands }, { data: vats }, { data: sups }] = await Promise.all([
    supabase.from("product_categories").select("id,name").order("name"),
    supabase.from("brands").select("id,name").order("name"),
    supabase.from("vat_rates").select("id,code").order("code"),
    supabase.from("v_party_list").select("party_id,name").eq("is_supplier", true).order("name").limit(500),
  ]);
  const opts = (r: { id?: string; party_id?: string; name?: string; code?: string }[] | null, f: (x: { name?: string; code?: string }) => string) =>
    (r ?? []).map((x) => [String(x.id ?? x.party_id), f(x)] as [string, string]);

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/productos" className="text-sm text-muted hover:underline">Productos</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">{v.name} <span className="font-mono text-base font-normal text-muted">{v.code}</span></h1>
        {!canEdit && <p className="text-sm text-muted">Tu usuario puede ver esta ficha pero no editarla.</p>}
      </header>
      <EditForm action={updateProductAction.bind(null, id)} backHref="/productos">
        <fieldset disabled={!canEdit} className="space-y-5">
          <Card title="Variante (lo que se vende)">
            <Field name="v_name" label="Nombre" value={v.name} wide />
            <Pick name="status" label="Estado" value={v.status} options={[["active", "Activo"], ["review", "Por revisar"], ["inactive", "Inactivo"]]} />
            <Field name="color" label="Color" value={v.color} />
            <Field name="quality" label="Calidad" value={v.quality} />
            <Field name="finish" label="Terminación" value={v.finish} />
            <Field name="supplier_sku" label="Código del proveedor" value={v.supplier_sku} />
            <Field name="barcode" label="Código de barras" value={v.barcode} />
          </Card>
          <Card title={`Producto base ${p.code}`}>
            <Field name="name" label="Nombre del producto" value={p.name} wide />
            <Pick name="kind" label="Tipo" value={String(p.kind)} options={[["product", "Producto"], ["service", "Servicio"]]} />
            <Pick name="category_id" label="Categoría" value={p.category_id as string | null} options={opts(cats, (x) => x.name ?? "")} empty="A confirmar" />
            <Pick name="brand_id" label="Marca" value={p.brand_id as string | null} options={opts(brands, (x) => x.name ?? "")} empty="A confirmar" />
            <Pick name="default_supplier_id" label="Proveedor habitual" value={p.default_supplier_id as string | null} options={opts(sups, (x) => x.name ?? "")} empty="A confirmar" />
            <Pick name="vat_rate_sale_id" label="IVA de venta" value={p.vat_rate_sale_id as string | null} options={opts(vats, (x) => VAT_LABEL[x.code ?? ""] ?? x.code ?? "")} empty="A confirmar" />
            <Pick name="vat_rate_purchase_id" label="IVA de compra" value={p.vat_rate_purchase_id as string | null} options={opts(vats, (x) => VAT_LABEL[x.code ?? ""] ?? x.code ?? "")} empty="A confirmar" />
            <Area name="description" label="Descripción" value={p.description as string | null} />
          </Card>
          <Card title="Medidas y peso">
            <Field name="length_mm" label="Largo (mm)" value={p.length_mm} />
            <Field name="width_mm" label="Ancho (mm)" value={p.width_mm} />
            <Field name="thickness_mm" label="Espesor (mm)" value={p.thickness_mm} />
            <Field name="weight_kg" label="Peso (kg)" value={p.weight_kg} hint="Las unidades, piezas por m² y cajas se editan en una próxima etapa." />
          </Card>
        </fieldset>
      </EditForm>
    </div>
  );
}
