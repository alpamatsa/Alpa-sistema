"use server";

import { revalidatePath } from "next/cache";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import type { FormState } from "@/shared/ui/edit-form";

const NUMERIC = new Set(["minutos_por_carga", "minutos_por_descarga", "velocidad_promedio_kmh", "pedido_chico_kg", "pedido_grande_kg",
  "redondeo_horas", "largo_max_despacho_m", "jornada_max_horas", "max_paradas_viaje", "factor_ruta"]);

export async function saveConfigAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const perms = await getMyPermissions();
  if (!perms.has("logistics.update")) return { error: "Tu usuario no puede modificar la configuración de logística.", ok: false };
  const supabase = await createClient();
  const { data: rows, error: e0 } = await supabase.from("logistics_config").select("key,value");
  if (e0) return { error: e0.message.slice(0, 150), ok: false };
  for (const r of rows ?? []) {
    const key = r.key as string;
    if (!fd.has(`c_${key}`)) continue;
    const raw = String(fd.get(`c_${key}`) ?? "").trim().slice(0, 500);
    if (raw === ((r.value as string | null) ?? "")) continue;
    if (NUMERIC.has(key)) {
      const n = Number(raw.replace(",", "."));
      if (!Number.isFinite(n) || n < 0) return { error: `“${key}” tiene que ser un número mayor o igual a cero.`, ok: false };
    }
    const { error } = await supabase.from("logistics_config").update({ value: raw === "" ? null : NUMERIC.has(key) ? raw.replace(",", ".") : raw }).eq("key", key);
    if (error) return { error: "No se pudo guardar: " + error.message.slice(0, 150), ok: false };
  }
  revalidatePath("/logistica/configuracion");
  return { error: null, ok: true };
}

import { redirect } from "next/navigation";
import { calculate, type Material } from "@/modules/logistics/calc";

const planUrl = (id: string, msg?: string, kind: "err" | "ok" = "err") => `/logistica/planificaciones/${id}${msg ? `?${kind}=${encodeURIComponent(msg)}` : ""}`;

export async function createPlanAction(fd: FormData): Promise<void> {
  const perms = await getMyPermissions();
  if (!perms.has("logistics.create")) redirect("/logistica/planificaciones?err=" + encodeURIComponent("Tu usuario no puede crear planificaciones."));
  const name = String(fd.get("name") ?? "").trim().slice(0, 120);
  const date = String(fd.get("ship_date") ?? "");
  if (!name) redirect("/logistica/planificaciones?err=" + encodeURIComponent("Poné un nombre para la planificación."));
  const supabase = await createClient();
  const { data, error } = await supabase.from("shipment_plans")
    .insert({ name, ship_date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null }).select("id").single();
  if (error || !data) redirect("/logistica/planificaciones?err=" + encodeURIComponent("No se pudo crear: " + (error?.message ?? "").slice(0, 150)));
  revalidatePath("/logistica/planificaciones");
  redirect(planUrl(data.id as string));
}

type SaleLine = { id: string; line_no: number; variant_id: string | null; code_text: string | null; description: string; quantity: number };
type VariantData = { variant_id: string; material_id: string | null };

export async function addSaleAction(planId: string, fd: FormData): Promise<void> {
  const perms = await getMyPermissions();
  if (!perms.has("logistics.create")) redirect(planUrl(planId, "Tu usuario no puede agregar pedidos."));
  const num = Number(String(fd.get("sale_number") ?? "").replace(/\D/g, ""));
  if (!Number.isInteger(num) || num <= 0) redirect(planUrl(planId, "Escribí el número de venta."));
  const supabase = await createClient();
  const { data: sale } = await supabase.from("sales").select("id,number,customer_name_text,customer_id,status").eq("number", num).is("deleted_at", null).maybeSingle();
  if (!sale) redirect(planUrl(planId, `No existe la venta ${num}.`));
  if (sale!.status === "cancelled") redirect(planUrl(planId, "Esa venta está anulada."));
  const saleId = sale!.id as string;
  const [{ data: lines }, { data: rem }] = await Promise.all([
    supabase.from("sale_lines").select("id,line_no,variant_id,code_text,description,quantity").eq("sale_id", saleId).order("line_no"),
    supabase.from("remitos").select("delivery_address,contact_text").eq("sale_id", saleId).is("deleted_at", null).order("number", { ascending: false }).limit(1),
  ]);
  const ls = ((lines ?? []) as SaleLine[]).filter((l) => Number(l.quantity) > 0);
  const varIds = [...new Set(ls.map((l) => l.variant_id).filter((v): v is string => !!v))];
  const [{ data: vars }, { data: vdata }] = await Promise.all([
    varIds.length ? supabase.from("product_variants").select("id,products(kind)").in("id", varIds) : Promise.resolve({ data: [] }),
    varIds.length ? supabase.from("v_logistics_variant_data").select("variant_id,material_id").in("variant_id", varIds) : Promise.resolve({ data: [] }),
  ]);
  const kind = new Map(((vars ?? []) as unknown as { id: string; products: { kind: string } | { kind: string }[] | null }[])
    .map((v) => [v.id, Array.isArray(v.products) ? v.products[0]?.kind : v.products?.kind]));
  const matOf = new Map(((vdata ?? []) as VariantData[]).map((v) => [v.variant_id, v.material_id]));
  const matIds = [...new Set([...matOf.values()].flatMap((m) => (m ? m.split("|").map((x) => x.trim()) : [])))];
  const { data: mats } = matIds.length ? await supabase.from("logistics_materials").select("*").in("id", matIds) : { data: [] };
  const matById = new Map(((mats ?? []) as Material[]).map((m) => [m.id, m]));

  const items = ls.filter((l) => !(l.variant_id && kind.get(l.variant_id) === "service")).map((l) => {
    const ids = (l.variant_id ? matOf.get(l.variant_id) : null)?.split("|").map((x) => x.trim()).filter(Boolean) ?? [];
    const cands = ids.map((i) => matById.get(i)).filter((m): m is Material => !!m);
    cands.sort((a, b) => (a.length_m ?? 99) - (b.length_m ?? 99));
    const mat = cands[0] ?? null;
    const r = calculate(mat, Number(l.quantity));
    if (cands.length > 1) r.warnings.unshift("Hay barras de distintos largos para este producto: se tomó la más corta (en el depósito se cortan).");
    return {
      sale_line_id: l.id, variant_id: l.variant_id, code_text: l.code_text, description: l.description, qty_sold: Number(l.quantity),
      unit_sold: mat?.contagram_unit ?? null, material_id: mat?.id ?? null, piece_qty: r.pieceQty, logistic_unit: r.logisticUnit,
      meters: r.meters, piece_length_m: r.pieceLength, weight_kg: r.weightKg, warnings: r.warnings,
    };
  });
  if (items.length === 0) redirect(planUrl(planId, "La venta no tiene productos para enviar (solo servicios)."));
  const { error } = await supabase.rpc("create_shipment_order", {
    p_plan_id: planId, p_sale_id: saleId, p_customer: (sale!.customer_name_text as string) || `Venta ${num}`,
    p_address: String(fd.get("address") ?? "").trim() || (rem?.[0]?.delivery_address as string | undefined) || "",
    p_maps_url: String(fd.get("maps_url") ?? "").trim().slice(0, 500),
    p_phone: String(fd.get("phone") ?? "").trim().slice(0, 60) || (rem?.[0]?.contact_text as string | undefined) || "",
    p_notes: String(fd.get("notes") ?? "").trim().slice(0, 500), p_items: items,
  });
  if (error) redirect(planUrl(planId, error.message.slice(0, 200)));
  revalidatePath(`/logistica/planificaciones/${planId}`);
  redirect(planUrl(planId, `Se agregó la venta ${num}.`, "ok"));
}

export async function cancelOrderAction(planId: string, orderId: string): Promise<void> {
  const perms = await getMyPermissions();
  if (!perms.has("logistics.update")) redirect(planUrl(planId, "Tu usuario no puede modificar pedidos."));
  const supabase = await createClient();
  const { error } = await supabase.from("shipment_orders").update({ status: "CANCELADO" }).eq("id", orderId).eq("plan_id", planId);
  if (error) redirect(planUrl(planId, error.message.slice(0, 150)));
  revalidatePath(`/logistica/planificaciones/${planId}`);
  redirect(planUrl(planId, "Pedido sacado de la planificación.", "ok"));
}

export async function setPlanStatusAction(planId: string, status: "EN_CARGA" | "CONFIRMADA"): Promise<void> {
  const perms = await getMyPermissions();
  if (!perms.has("logistics.update")) redirect(planUrl(planId, "Tu usuario no puede modificar planificaciones."));
  const supabase = await createClient();
  const { error } = await supabase.from("shipment_plans").update({ status }).eq("id", planId).is("deleted_at", null);
  if (error) redirect(planUrl(planId, error.message.slice(0, 150)));
  revalidatePath(`/logistica/planificaciones/${planId}`);
  redirect(planUrl(planId));
}

export async function createTokenAction(_prev: { error: string | null; token: string | null }, fd: FormData): Promise<{ error: string | null; token: string | null }> {
  const name = String(fd.get("name") ?? "").trim().slice(0, 80);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_api_token", { p_name: name });
  if (error) return { error: error.message.slice(0, 200), token: null };
  revalidatePath("/logistica/conexion");
  return { error: null, token: data as string };
}

export async function revokeTokenAction(id: string): Promise<void> {
  const supabase = await createClient();
  await supabase.rpc("revoke_api_token", { p_id: id });
  revalidatePath("/logistica/conexion");
  redirect("/logistica/conexion");
}
