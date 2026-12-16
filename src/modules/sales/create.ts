"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";

export type SaleState = { error: string | null };

const line = z.object({
  variant_id: z.string().uuid().nullable(),
  description: z.string().trim().min(1, "Cada renglón necesita una descripción.").max(300),
  quantity: z.number().positive("La cantidad tiene que ser mayor a cero."),
  unit_price: z.number().min(0, "El precio no puede ser negativo."),
  discount_pct: z.number().min(0).max(100, "La bonificación va de 0 a 100."),
  vat_rate: z.number().refine((v) => [0, 2.5, 5, 10.5, 21, 27].includes(v), "IVA no válido."),
});
const doc = z.object({
  customer_id: z.string().uuid("Elegí un cliente."),
  sale_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida."),
  notes: z.string().trim().max(2000),
  lines: z.array(line).min(1, "Agregá al menos un producto.").max(200),
});

export async function createSaleAction(_prev: SaleState, fd: FormData): Promise<SaleState> {
  if (!(await getMyPermissions()).has("sales.create")) return { error: "Tu usuario no tiene permiso para crear ventas." };
  let raw: unknown;
  try { raw = JSON.parse(String(fd.get("payload") ?? "")); } catch { return { error: "No se pudo leer el formulario. Probá de nuevo." }; }
  const parsed = doc.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_sale", { p: parsed.data });
  if (error) return { error: error.message };
  redirect(`/ventas/${(data as { id: string }).id}`);
}
