"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { storePurchaseFile } from "./file";

export type PurchaseState = { error: string | null };

const line = z.object({
  variant_id: z.string().uuid().nullable(),
  description: z.string().trim().min(1, "Cada renglón necesita una descripción.").max(300),
  quantity: z.number().positive("La cantidad tiene que ser mayor a cero."),
  unit_cost: z.number().min(0, "El costo no puede ser negativo."),
  discount_pct: z.number().min(0, "El descuento no puede ser negativo.").max(100, "El descuento no puede superar 100%.").default(0),
  vat_rate: z.number().refine((v) => [0, 2.5, 5, 10.5, 21, 27].includes(v), "IVA no válido."),
});
const doc = z.object({
  supplier_id: z.string().uuid("Elegí un proveedor."),
  doc_kind: z.enum(["invoice", "credit_note", "debit_note", "internal"], "Elegí el tipo de comprobante."),
  invoice_type: z.string().trim().max(5), point_of_sale: z.string().trim().max(10), doc_number: z.string().trim().max(20),
  issue_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de emisión inválida."),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de vencimiento inválida.").or(z.literal("")),
  currency_code: z.enum(["ARS", "USD"], "Elegí la moneda."),
  exchange_rate: z.string().trim().refine((v) => v === "" || Number(v.replace(",", ".")) > 0, "El tipo de cambio tiene que ser mayor a cero."),
  exchange_rate_source: z.string().trim().max(60),
  category_id: z.string().uuid().or(z.literal("")),
  payment_method_text: z.string().trim().max(100), internal_note: z.string().trim().max(2000),
  discount_mode: z.enum(["amount", "percent"]),
  discount_value: z.string().trim().refine((v) => v === "" || (Number.isFinite(Number(v.replace(",", "."))) && Number(v.replace(",", ".")) >= 0), "El descuento tiene que ser un número mayor o igual a cero."),
  charges: z.array(z.object({ concept: z.string().min(1).max(60), amount: z.number().positive("Cada percepción, impuesto o interés necesita un importe mayor a cero.") })).max(60),
  lines: z.array(line).min(1, "Agregá al menos un producto.").max(200),
});

export async function createPurchaseAction(_prev: PurchaseState, fd: FormData): Promise<PurchaseState> {
  if (!(await getMyPermissions()).has("purchases.create")) return { error: "Tu usuario no tiene permiso para crear compras." };
  let raw: unknown;
  try { raw = JSON.parse(String(fd.get("payload") ?? "")); } catch { return { error: "No se pudo leer el formulario. Probá de nuevo." }; }
  const parsed = doc.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_purchase", { p: { ...d, exchange_rate: d.exchange_rate.replace(",", "."), discount_value: d.discount_value.replace(",", ".") } });
  if (error) return { error: error.message };
  const id = (data as { id: string }).id;
  const file = fd.get("file");
  let q = "";
  if (file instanceof File && file.size > 0) {
    const err = await storePurchaseFile(id, file);
    if (err) q = `?archivo=${encodeURIComponent(err.slice(0, 160))}`;
  }
  redirect(`/compras/${id}${q}`);
}
