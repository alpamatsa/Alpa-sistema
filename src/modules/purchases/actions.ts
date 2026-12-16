"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import type { FormState } from "@/shared/ui/edit-form";

const txt = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida.");
const optDate = date.or(z.literal("")).transform((v) => (v === "" ? null : v));
const money = (label: string) => z.string().trim().transform((v) => (v.includes(",") ? v.replace(/\./g, "").replace(",", ".") : v)).refine((v) => v !== "" && Number.isFinite(Number(v)), `${label}: poné un importe válido.`).transform(Number);
const AMOUNTS = ["subtotal", "discount", "net_untaxed", "net_exempt", "net_taxed", "vat_2_5", "vat_5", "vat_10_5", "vat_21", "vat_27", "perc_vat", "perc_iibb", "other_taxes", "total"] as const;

const schema = z.object({
  issue_date: date, due_date: optDate, service_from: optDate, service_to: optDate,
  invoice_type: txt(5), point_of_sale: txt(10), doc_number: txt(20),
  currency_code: z.enum(["ARS", "USD"], "Elegí la moneda."),
  currency_confirmed: z.boolean(),
  exchange_rate: z.string().trim().transform((v) => v.replace(",", ".")).refine((v) => v === "" || Number(v) > 0, "El tipo de cambio tiene que ser mayor a cero.").transform((v) => (v === "" ? null : Number(v))),
  exchange_rate_source: txt(60), category_id: z.string().uuid().or(z.literal("")).transform((v) => (v === "" ? null : v)),
  products_text: txt(2000), payment_method_text: txt(100), internal_note: txt(2000),
  confirm_amounts: z.boolean(),
  ...Object.fromEntries(AMOUNTS.map((k) => [k, money(k)])),
}) as unknown as z.ZodType<Record<string, unknown>>;

export async function updatePurchaseAction(docId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await getMyPermissions()).has("purchases.update")) return { error: "Tu usuario no tiene permiso para editar compras.", ok: false };
  const raw: Record<string, unknown> = Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));
  raw.currency_confirmed = fd.get("currency_confirmed") === "on";
  raw.confirm_amounts = fd.get("confirm_amounts") === "on";
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };
  const v = parsed.data;
  const supabase = await createClient();
  const { data: cur } = await supabase.from("purchase_documents").select(AMOUNTS.join(",")).eq("id", docId).maybeSingle();
  if (!cur) return { error: "No se encontró el comprobante (o no tenés permiso para verlo).", ok: false };
  const row = cur as unknown as Record<string, number>;
  const changed = AMOUNTS.some((k) => Math.abs(Number(row[k]) - Number(v[k])) > 0.004);
  if (changed && !v.confirm_amounts) return { error: "Cambiaste importes: tildá la confirmación para guardar.", ok: false };

  const update: Record<string, unknown> = {
    issue_date: v.issue_date, due_date: v.due_date, service_from: v.service_from, service_to: v.service_to,
    invoice_type: v.invoice_type, point_of_sale: v.point_of_sale, doc_number: v.doc_number,
    currency_code: v.currency_code, currency_confirmed: v.currency_confirmed, exchange_rate: v.exchange_rate, exchange_rate_source: v.exchange_rate_source,
    category_id: v.category_id, products_text: v.products_text, payment_method_text: v.payment_method_text, internal_note: v.internal_note,
  };
  for (const k of AMOUNTS) update[k] = v[k];
  const { error } = await supabase.from("purchase_documents").update(update).eq("id", docId);
  if (error) return { error: `No se pudo guardar: ${error.message}`, ok: false };
  revalidatePath("/compras");
  return { error: null, ok: true };
}
