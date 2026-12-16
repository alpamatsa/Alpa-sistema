"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMyPermissions } from "@/shared/lib/permissions";
import { z } from "zod";
import { createClient } from "@/shared/lib/supabase/server";
import { VAT_RATES } from "@/modules/quotes/calc";

const line = z.object({
  variant_id: z.string().uuid().nullable(),
  code: z.string().trim().max(40).nullable(),
  description: z.string().trim().min(1, "Cada línea necesita una descripción.").max(300),
  quantity: z.number().positive("La cantidad tiene que ser mayor a cero."),
  unit_price: z.number().min(0, "El precio no puede ser negativo."),
  discount_pct: z.number().min(0).max(100, "La bonificación va de 0 a 100."),
  vat_rate: z.number().refine((v) => (VAT_RATES as readonly number[]).includes(v), "IVA no válido."),
});
const quote = z.object({
  customer_id: z.string().uuid("Elegí un cliente."),
  issue_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de emisión inválida."),
  valid_until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de vencimiento inválida.").or(z.literal("")),
  category: z.string().trim().max(60),
  salesperson: z.string().trim().max(80),
  payment_terms: z.string().trim().max(1000),
  shipping_terms: z.string().trim().max(1000),
  customer_note: z.string().trim().max(2000),
  internal_note: z.string().trim().max(2000),
  lines: z.array(line).min(1, "Agregá al menos un producto.").max(200),
});

export type QuoteState = { error: string | null };

export async function createQuoteAction(_prev: QuoteState, formData: FormData): Promise<QuoteState> {
  let raw: unknown;
  try { raw = JSON.parse(String(formData.get("payload") ?? "")); } catch { return { error: "No se pudo leer el presupuesto. Probá de nuevo." }; }
  const parsed = quote.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_quote", { p: parsed.data });
  if (error) return { error: error.message.includes("permission") || error.code === "42501" ? "No tenés permiso para crear presupuestos." : error.message };

  redirect(`/presupuestos/${(data as { id: string }).id}`);
}

const editQuote = z.object({
  customer_id: z.string().uuid().or(z.literal("")),
  status: z.enum(["draft", "pending", "accepted", "rejected", "expired", "converted"], "Estado no válido."),
  issue_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de emisión inválida."),
  valid_until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de vencimiento inválida.").or(z.literal("")),
  category: z.string().trim().max(60), salesperson: z.string().trim().max(80),
  payment_terms: z.string().trim().max(1000), shipping_terms: z.string().trim().max(1000),
  customer_note: z.string().trim().max(2000), internal_note: z.string().trim().max(2000),
  lines: z.array(line).max(200).optional(),
});

export async function updateQuoteAction(id: string, _prev: QuoteState, formData: FormData): Promise<QuoteState> {
  if (!(await getMyPermissions()).has("quotes.update")) return { error: "Tu usuario no tiene permiso para editar presupuestos." };
  let raw: unknown;
  try { raw = JSON.parse(String(formData.get("payload") ?? "")); } catch { return { error: "No se pudo leer el presupuesto. Probá de nuevo." }; }
  const parsed = editQuote.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (parsed.data.lines && parsed.data.lines.length === 0) return { error: "Agregá al menos un producto." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_quote", { p: { ...parsed.data, id } });
  if (error) return { error: error.message };
  revalidatePath("/presupuestos");
  redirect(`/presupuestos/${id}`);
}

/** Convierte un presupuesto en venta: copia productos e importes (no mueve stock ni guarda costos todavía). */
export async function convertQuoteAction(id: string, fd: FormData): Promise<void> {
  const perms = await getMyPermissions();
  if (!perms.has("quotes.update") || !perms.has("sales.create")) redirect(`/presupuestos/${id}?err=${encodeURIComponent("Tu usuario no tiene permiso para convertir presupuestos en ventas.")}`);
  if (fd.get("confirm") !== "on") redirect(`/presupuestos/${id}?err=${encodeURIComponent("Tildá la confirmación para convertir.")}`);
  const raw = String(fd.get("sale_date") ?? "");
  const saleDate = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("convert_quote_to_sale", { p_quote_id: id, p_sale_date: saleDate, p_notes: null });
  if (error) redirect(`/presupuestos/${id}?err=${encodeURIComponent(error.message.slice(0, 200))}`);
  revalidatePath("/presupuestos");
  revalidatePath("/ventas");
  redirect(`/ventas/${(data as { id: string }).id}`);
}
