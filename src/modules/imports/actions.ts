"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import type { FormState } from "@/shared/ui/edit-form";

import { STATUSES } from "./constants";

const uuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);
const txt = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));
const optDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida.").or(z.literal("")).transform((v) => (v === "" ? null : v));
const CUR = z.enum(["USD", "CNY", "EUR", "ARS"], "Elegí la moneda.");
const dec = (label: string, opts: { min?: number; required?: boolean } = {}) => z.string().trim().transform((v) => (v.includes(",") ? v.replace(/\./g, "").replace(",", ".") : v))
  .refine((v) => (v === "" ? !opts.required : Number.isFinite(Number(v)) && Number(v) >= (opts.min ?? 0)), `${label}: poné un número válido.`).transform((v) => (v === "" ? null : Number(v)));

const header = z.object({
  supplier_id: z.string().uuid().or(z.literal("")).transform((v) => (v === "" ? null : v)), supplier_name_text: txt(160),
  reference: txt(120), incoterm: txt(20), container_text: txt(120), currency_code: CUR,
  order_date: optDate, ship_date: optDate, eta_date: optDate, arrival_date: optDate,
  exchange_rate: dec("Tipo de cambio", { min: 0.000001 }), exchange_rate_source: txt(60), notes: txt(4000),
});
const readHeader = (fd: FormData) => header.safeParse(Object.fromEntries(Object.keys(header.shape).map((k) => [k, String(fd.get(k) ?? "")])));

export async function createShipmentAction(_p: FormState, fd: FormData): Promise<FormState> {
  if (!(await getMyPermissions()).has("purchases.create")) return { error: "Tu usuario no tiene permiso para crear importaciones.", ok: false };
  const parsed = readHeader(fd);
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.from("import_shipments").insert(parsed.data).select("id").single();
  if (error || !data) return { error: "No se pudo crear la importación.", ok: false };
  revalidatePath("/importaciones");
  redirect(`/importaciones/${data.id}`);
}

export async function updateShipmentAction(id: string, _p: FormState, fd: FormData): Promise<FormState> {
  if (!(await getMyPermissions()).has("purchases.update")) return { error: "Tu usuario no tiene permiso para editar importaciones.", ok: false };
  const parsed = readHeader(fd);
  if (!parsed.success || !uuid(id)) return { error: parsed.success ? "Datos inválidos." : parsed.error.issues[0].message, ok: false };
  const supabase = await createClient();
  const { error } = await supabase.from("import_shipments").update(parsed.data).eq("id", id);
  if (error) return { error: "No se pudo guardar.", ok: false };
  revalidatePath(`/importaciones/${id}`);
  return { error: null, ok: true };
}

/** Avanza o retrocede el estado (o cancela con confirmación). Al llegar al depósito completa la fecha de llegada si falta. */
export async function setStatusAction(id: string, status: string, fd: FormData): Promise<void> {
  if (!uuid(id) || !(await getMyPermissions()).has("purchases.update")) return;
  if (status !== "CANCELADO" && !(STATUSES as readonly string[]).includes(status)) return;
  if (status === "CANCELADO" && fd.get("confirm") !== "on") redirect(`/importaciones/${id}?err=${encodeURIComponent("Tildá la confirmación para cancelar la importación.")}`);
  const supabase = await createClient();
  const patch: Record<string, unknown> = { status };
  if (status === "EN_DEPOSITO") {
    const { data: cur } = await supabase.from("import_shipments").select("arrival_date").eq("id", id).maybeSingle();
    if (cur && !cur.arrival_date) patch.arrival_date = new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
  }
  await supabase.from("import_shipments").update(patch).eq("id", id);
  revalidatePath(`/importaciones/${id}`);
  revalidatePath("/importaciones");
}

const item = z.object({
  variant_id: z.string().uuid().or(z.literal("")).transform((v) => (v === "" ? null : v)), code_text: txt(60),
  description: z.string().trim().min(1, "Poné el producto o una descripción.").max(300),
  quantity: dec("Cantidad", { min: 0.0001, required: true }), unit_price: dec("Precio unitario", { required: true }),
});
export async function addItemAction(shipmentId: string, fd: FormData): Promise<void> {
  if (!uuid(shipmentId) || !(await getMyPermissions()).has("purchases.update")) return;
  const parsed = item.safeParse(Object.fromEntries(["variant_id", "code_text", "description", "quantity", "unit_price"].map((k) => [k, String(fd.get(k) ?? "")])));
  if (!parsed.success || !parsed.data.quantity || parsed.data.quantity <= 0) redirect(`/importaciones/${shipmentId}?err=${encodeURIComponent(parsed.success ? "La cantidad tiene que ser mayor a cero." : parsed.error.issues[0].message)}`);
  const supabase = await createClient();
  const { data: last } = await supabase.from("import_shipment_items").select("line_no").eq("shipment_id", shipmentId).order("line_no", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("import_shipment_items").insert({ ...parsed.data, shipment_id: shipmentId, line_no: Number(last?.line_no ?? 0) + 1 });
  if (error) redirect(`/importaciones/${shipmentId}?err=${encodeURIComponent("No se pudo agregar el producto.")}`);
  revalidatePath(`/importaciones/${shipmentId}`);
}
export async function removeItemAction(shipmentId: string, itemId: string): Promise<void> {
  if (!uuid(shipmentId) || !uuid(itemId) || !(await getMyPermissions()).has("purchases.update")) return;
  const supabase = await createClient();
  await supabase.from("import_shipment_items").update({ deleted_at: new Date().toISOString() }).eq("id", itemId).eq("shipment_id", shipmentId);
  revalidatePath(`/importaciones/${shipmentId}`);
}

const cost = z.object({
  concept: z.enum(["FLETE_INTERNACIONAL", "ADUANA", "DESPACHANTE_PUERTO", "FLETE_LOCAL", "OTRO"], "Elegí el concepto."),
  description: txt(200), amount: dec("Importe", { required: true }), currency_code: CUR, exchange_rate: dec("Tipo de cambio", { min: 0.000001 }),
  cost_date: optDate, supplier_text: txt(120),
});
export async function addCostAction(shipmentId: string, fd: FormData): Promise<void> {
  if (!uuid(shipmentId) || !(await getMyPermissions()).has("purchases.update")) return;
  const parsed = cost.safeParse(Object.fromEntries(["concept", "description", "amount", "currency_code", "exchange_rate", "cost_date", "supplier_text"].map((k) => [k, String(fd.get(k) ?? "")])));
  const fail = (m: string) => redirect(`/importaciones/${shipmentId}?err=${encodeURIComponent(m)}`);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const c = parsed.data;
  if (c.currency_code !== "ARS" && !c.exchange_rate) return fail("Los costos en moneda extranjera necesitan el tipo de cambio.");
  const supabase = await createClient();
  const { error } = await supabase.from("import_shipment_costs").insert({ ...c, exchange_rate: c.currency_code === "ARS" ? null : c.exchange_rate, shipment_id: shipmentId });
  if (error) return fail("No se pudo agregar el costo.");
  revalidatePath(`/importaciones/${shipmentId}`);
}
export async function removeCostAction(shipmentId: string, costId: string): Promise<void> {
  if (!uuid(shipmentId) || !uuid(costId) || !(await getMyPermissions()).has("purchases.update")) return;
  const supabase = await createClient();
  await supabase.from("import_shipment_costs").update({ deleted_at: new Date().toISOString() }).eq("id", costId).eq("shipment_id", shipmentId);
  revalidatePath(`/importaciones/${shipmentId}`);
}

/** Crea el producto (en estado "por revisar") a partir de un renglón de descripción libre y lo vincula. */
export async function createProductFromItemAction(shipmentId: string, itemId: string): Promise<void> {
  if (!uuid(shipmentId) || !uuid(itemId)) return;
  const perms = await getMyPermissions();
  const fail = (m: string) => redirect(`/importaciones/${shipmentId}?err=${encodeURIComponent(m)}`);
  if (!perms.has("products.create") || !perms.has("purchases.update")) return fail("Tu usuario no tiene permiso para crear productos.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_product_from_import_item", { p_item: itemId });
  if (error) return fail(error.message.slice(0, 160));
  revalidatePath(`/importaciones/${shipmentId}`);
  revalidatePath("/productos");
}

/** Ingresa al Depósito Escobar los productos vinculados que todavía no entraron (con confirmación). */
export async function receiveStockAction(shipmentId: string, fd: FormData): Promise<void> {
  if (!uuid(shipmentId)) return;
  const perms = await getMyPermissions();
  const fail = (m: string) => redirect(`/importaciones/${shipmentId}?err=${encodeURIComponent(m)}`);
  if (!perms.has("stock.create") || !perms.has("purchases.update")) return fail("Tu usuario no tiene permiso para ingresar stock.");
  if (fd.get("confirm") !== "on") return fail("Tildá la confirmación para ingresar el stock.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("receive_import_shipment", { p_id: shipmentId });
  if (error) return fail(error.message.slice(0, 160));
  revalidatePath(`/importaciones/${shipmentId}`);
  revalidatePath("/stock");
}
