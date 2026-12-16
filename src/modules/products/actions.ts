"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import type { FormState } from "@/shared/ui/edit-form";

const txt = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));
const dec = (label: string, allowZero = false) => z.string().trim().transform((v) => v.replace(",", ".")).refine((v) => v === "" || (Number.isFinite(Number(v)) && (allowZero ? Number(v) >= 0 : Number(v) > 0)), `${label}: poné un número${allowZero ? "" : " mayor a cero"}.`).transform((v) => (v === "" ? null : Number(v)));
const uuid = z.string().uuid().or(z.literal("")).transform((v) => (v === "" ? null : v));

const schema = z.object({
  name: z.string().trim().min(1, "El nombre del producto no puede quedar vacío.").max(200),
  v_name: z.string().trim().min(1, "El nombre de la variante no puede quedar vacío.").max(200),
  kind: z.enum(["product", "service"], "Elegí producto o servicio."),
  status: z.enum(["active", "inactive", "review"], "Elegí un estado."),
  description: txt(2000),
  category_id: uuid, brand_id: uuid, default_supplier_id: uuid,
  vat_rate_sale_id: uuid, vat_rate_purchase_id: uuid,
  length_mm: dec("Largo"), width_mm: dec("Ancho"), thickness_mm: dec("Espesor"), weight_kg: dec("Peso", true),
  color: txt(60), quality: txt(60), finish: txt(60), supplier_sku: txt(60), barcode: txt(60),
});

export async function updateProductAction(variantId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await getMyPermissions()).has("products.update")) return { error: "Tu usuario no tiene permiso para editar productos.", ok: false };
  const parsed = schema.safeParse(Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)])));
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };
  const v = parsed.data;
  const supabase = await createClient();
  const { data: variant, error: e0 } = await supabase.from("product_variants").select("product_id").eq("id", variantId).maybeSingle();
  if (e0 || !variant) return { error: "No se encontró el producto.", ok: false };

  const { error: e1 } = await supabase.from("products").update({
    name: v.name, kind: v.kind, description: v.description, category_id: v.category_id, brand_id: v.brand_id, default_supplier_id: v.default_supplier_id,
    vat_rate_sale_id: v.vat_rate_sale_id, vat_rate_purchase_id: v.vat_rate_purchase_id,
    length_mm: v.length_mm, width_mm: v.width_mm, thickness_mm: v.thickness_mm, weight_kg: v.weight_kg,
  }).eq("id", variant.product_id);
  if (e1) return { error: `No se pudo guardar el producto: ${e1.message}`, ok: false };
  const { error: e2 } = await supabase.from("product_variants").update({
    name: v.v_name, status: v.status, color: v.color, quality: v.quality, finish: v.finish, supplier_sku: v.supplier_sku, barcode: v.barcode,
  }).eq("id", variantId);
  if (e2) return { error: `No se pudo guardar la variante: ${e2.message}`, ok: false };
  revalidatePath("/productos");
  return { error: null, ok: true };
}
