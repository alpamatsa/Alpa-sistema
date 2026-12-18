"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import type { FormState } from "@/shared/ui/edit-form";

const schema = z.object({
  warehouse_id: z.string().uuid("Elegí el depósito."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida."),
  confirm: z.literal("on", "Tildá la confirmación para que la mercadería entre al stock."),
  lines: z.array(z.object({ line_id: z.string().uuid(), quantity: z.number().finite() })).max(200),
});

export async function receivePurchaseAction(docId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  if (!/^[0-9a-f-]{36}$/i.test(docId)) return { error: "Comprobante inválido.", ok: false };
  if (!(await getMyPermissions()).has("purchases.update")) return { error: "Tu usuario no tiene permiso para recibir mercadería.", ok: false };
  const lines: { line_id: string; quantity: number }[] = [];
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith("qty_")) continue;
    const t = String(v).trim();
    if (!t) continue;
    const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
    if (!Number.isFinite(n)) return { error: "Hay cantidades que no son números.", ok: false };
    if (n !== 0) lines.push({ line_id: k.slice(4), quantity: n });
  }
  const p = schema.safeParse({ warehouse_id: fd.get("warehouse_id"), date: fd.get("date"), confirm: fd.get("confirm") ?? undefined, lines });
  if (!p.success) return { error: p.error.issues[0].message, ok: false };
  if (!p.data.lines.length) return { error: "Indicá al menos una cantidad recibida.", ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("receive_purchase", { p_doc: docId, p_lines: p.data.lines, p_warehouse: p.data.warehouse_id, p_date: p.data.date });
  if (error) return { error: error.message, ok: false };
  revalidatePath(`/compras/${docId}`); revalidatePath("/stock");
  return { error: null, ok: true };
}
