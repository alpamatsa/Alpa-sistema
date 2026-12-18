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
// Las percepciones, impuestos e intereses se cargan en su propio bloque (purchase_document_charges) y no en esta lista.
const AMOUNTS = ["subtotal", "discount", "net_untaxed", "net_exempt", "net_taxed", "vat_2_5", "vat_5", "vat_10_5", "vat_21", "vat_27", "total"] as const;
const CONCEPTS = AMOUNTS.filter((k) => k !== "total" && k !== "subtotal");
const parseMoney = (v: string) => { const t = v.trim(); if (t === "") return NaN; const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t); return Number.isFinite(n) ? n : NaN; };

const schema = z.object({
  issue_date: date, due_date: optDate, service_from: optDate, service_to: optDate,
  invoice_type: txt(5), point_of_sale: txt(10), doc_number: txt(20),
  currency_code: z.enum(["ARS", "USD"], "Elegí la moneda."),
  currency_confirmed: z.boolean(),
  exchange_rate: z.string().trim().transform((v) => v.replace(",", ".")).refine((v) => v === "" || Number(v) > 0, "El tipo de cambio tiene que ser mayor a cero.").transform((v) => (v === "" ? null : Number(v))),
  exchange_rate_source: txt(60), category_id: z.string().uuid().or(z.literal("")).transform((v) => (v === "" ? null : v)),
  products_text: txt(2000), payment_method_text: txt(100), internal_note: txt(2000),
  confirm_amounts: z.boolean(),
  subtotal: money("Subtotal"), total: money("Total"),
}) as unknown as z.ZodType<Record<string, unknown>>;

export async function updatePurchaseAction(docId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await getMyPermissions()).has("purchases.update")) return { error: "Tu usuario no tiene permiso para editar compras.", ok: false };
  const raw: Record<string, unknown> = Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));
  raw.currency_confirmed = fd.get("currency_confirmed") === "on";
  raw.confirm_amounts = fd.get("confirm_amounts") === "on";
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };
  const v = parsed.data;
  // Conceptos de importe (neto, IVA por alicuota, percepciones...): los que no estan en la lista quedan en cero.
  const keys = fd.getAll("row_key").map(String), amts = fd.getAll("row_amount").map(String);
  for (const k of CONCEPTS) v[k] = 0;
  const seen = new Set<string>();
  for (let i = 0; i < keys.length; i++) {
    if (!(CONCEPTS as readonly string[]).includes(keys[i])) return { error: "Concepto de importe no válido.", ok: false };
    if (seen.has(keys[i])) return { error: "Hay un concepto repetido en los importes.", ok: false };
    seen.add(keys[i]);
    const n = amts[i].trim() === "" ? 0 : parseMoney(amts[i]);
    if (Number.isNaN(n)) return { error: "Hay un importe que no es un número válido.", ok: false };
    v[keys[i]] = n;
  }
  // Percepciones, impuestos e intereses (campo oculto "charges", si el formulario lo envía)
  const chargeSchema = z.array(z.object({ concept: z.string().min(1).max(60), amount: z.number().positive("Cada percepción, impuesto o interés necesita un importe mayor a cero.") })).max(60);
  let newCharges: z.infer<typeof chargeSchema> | null = null;
  if (fd.has("charges")) {
    try {
      const pc = chargeSchema.safeParse(JSON.parse(String(fd.get("charges"))));
      if (!pc.success) return { error: pc.error.issues[0].message, ok: false };
      newCharges = pc.data;
    } catch { return { error: "No se pudieron leer las percepciones e impuestos.", ok: false }; }
  }
  const supabase = await createClient();
  const { data: cur } = await supabase.from("purchase_documents").select([...AMOUNTS, "perc_vat", "perc_iibb", "other_taxes", "interest"].join(",")).eq("id", docId).maybeSingle();
  if (!cur) return { error: "No se encontró el comprobante (o no tenés permiso para verlo).", ok: false };
  const row = cur as unknown as Record<string, number>;
  const oldExtra = Number(row.perc_vat) + Number(row.perc_iibb) + Number(row.other_taxes) + Number(row.interest);
  const newExtra = newCharges ? Math.round(newCharges.reduce((p, c) => p + c.amount, 0) * 100) / 100 : oldExtra;
  const changed = AMOUNTS.some((k) => Math.abs(Number(row[k]) - Number(v[k])) > 0.004) || Math.abs(newExtra - oldExtra) > 0.004;
  // Si solo cambiaron las percepciones/impuestos y el total quedó como estaba, el total acompaña el cambio.
  if (newCharges && Math.abs(Number(row.total) - Number(v.total)) < 0.005) v.total = Math.round((Number(row.total) + newExtra - oldExtra) * 100) / 100;
  if (changed && !v.confirm_amounts) return { error: "Cambiaste importes: tildá la confirmación para guardar.", ok: false };

  const update: Record<string, unknown> = {
    issue_date: v.issue_date, due_date: v.due_date, service_from: v.service_from, service_to: v.service_to,
    invoice_type: v.invoice_type, point_of_sale: v.point_of_sale, doc_number: v.doc_number,
    currency_code: v.currency_code, currency_confirmed: v.currency_confirmed, exchange_rate: v.exchange_rate, exchange_rate_source: v.exchange_rate_source,
    category_id: v.category_id, products_text: v.products_text, payment_method_text: v.payment_method_text, internal_note: v.internal_note,
  };
  for (const k of AMOUNTS) update[k] = v[k];
  // Renglones de producto (opcional: solo si el formulario los envia y cambiaron)
  const lineSchema = z.array(z.object({
    variant_id: z.string().uuid().nullable(), description: z.string().trim().min(1, "Cada renglón necesita una descripción.").max(300),
    quantity: z.number().positive("La cantidad tiene que ser mayor a cero."), unit_cost: z.number().min(0, "El costo no puede ser negativo."),
    discount_pct: z.number().min(0).max(100).default(0),
    vat_rate: z.number().refine((x) => [0, 2.5, 5, 10.5, 21, 27].includes(x), "IVA no válido."),
  })).max(200);
  let newLines: z.infer<typeof lineSchema> | null = null;
  if (fd.has("lines")) {
    try {
      const pl = lineSchema.safeParse(JSON.parse(String(fd.get("lines"))));
      if (!pl.success) return { error: pl.error.issues[0].message, ok: false };
      newLines = pl.data;
    } catch { return { error: "No se pudieron leer los productos.", ok: false }; }
  }
  const { error } = await supabase.from("purchase_documents").update(update).eq("id", docId);
  if (error) return { error: `No se pudo guardar: ${error.message}`, ok: false };
  if (newLines) {
    const { data: old } = await supabase.from("purchase_document_lines").select("id,variant_id,description,quantity,unit_cost,discount_pct,vat_rate").eq("document_id", docId).is("deleted_at", null).order("line_no");
    const same = (old ?? []).length === newLines.length && (old ?? []).every((o, i) => o.variant_id === newLines![i].variant_id && o.description === newLines![i].description &&
      Number(o.quantity) === newLines![i].quantity && Number(o.unit_cost) === newLines![i].unit_cost && Number(o.discount_pct) === newLines![i].discount_pct && Number(o.vat_rate) === newLines![i].vat_rate);
    if (!same) {
      if (newLines.length) {
        const { error: ei } = await supabase.from("purchase_document_lines").insert(newLines.map((l, i) => ({ ...l, document_id: docId, line_no: i + 1 + (old?.length ?? 0) })));
        if (ei) return { error: `Se guardó el comprobante pero no los productos: ${ei.message}`, ok: false };
      }
      // Los renglones anteriores no se borran: se marcan como dados de baja.
      if (old?.length) {
        const { error: ed } = await supabase.from("purchase_document_lines").update({ deleted_at: new Date().toISOString() }).in("id", old.map((o) => o.id as string));
        if (ed) return { error: `No se pudieron dar de baja los renglones anteriores: ${ed.message}`, ok: false };
      }
    }
  }
  if (newCharges) {
    const { data: oldCh } = await supabase.from("purchase_document_charges").select("concept,amount").eq("document_id", docId).is("deleted_at", null);
    const sig = (xs: { concept: string; amount: number | string }[]) => xs.map((x) => `${x.concept}:${Number(x.amount).toFixed(2)}`).sort().join("|");
    // Un comprobante importado puede tener los importes sin detalle: se guardan igual en el nuevo bloque (mismo total).
    if (sig(oldCh ?? []) !== sig(newCharges) || ((oldCh ?? []).length === 0 && newCharges.length > 0)) {
      const { error: ec } = await supabase.rpc("set_purchase_charges", { p_doc: docId, p_charges: newCharges });
      if (ec) return { error: `Se guardó el comprobante pero no las percepciones e impuestos: ${ec.message}`, ok: false };
    }
  }
  revalidatePath("/compras");
  return { error: null, ok: true };
}
