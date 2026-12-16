"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import type { FormState } from "@/shared/ui/edit-form";

const num = (label: string, min?: number) => z.string().trim().transform((v) => (v.includes(",") ? v.replace(/\./g, "").replace(",", ".") : v))
  .refine((v) => v !== "" && Number.isFinite(Number(v)) && (min === undefined || Number(v) >= min), `${label}: poné un número válido.`).transform(Number);
const header = z.object({
  customer_id: z.string().uuid().or(z.literal("")).transform((v) => (v === "" ? null : v)),
  sale_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida."),
  status: z.enum(["draft", "confirmed", "cancelled"], "Elegí un estado."),
  notes: z.string().trim().max(2000).transform((v) => (v === "" ? null : v)),
  confirm_amounts: z.boolean(),
});

export async function updateSaleAction(saleId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await getMyPermissions()).has("sales.update")) return { error: "Tu usuario no tiene permiso para editar ventas.", ok: false };
  const g = (k: string) => String(fd.get(k) ?? "");
  const h = header.safeParse({ customer_id: g("customer_id"), sale_date: g("sale_date"), status: g("status"), notes: g("notes"), confirm_amounts: fd.get("confirm_amounts") === "on" });
  if (!h.success) return { error: h.error.issues[0].message, ok: false };
  const supabase = await createClient();
  const { data: lines } = await supabase.from("sale_lines").select("id,line_no,quantity,unit_price,net_total,total").eq("sale_id", saleId).order("line_no");
  if (!lines) return { error: "No se encontró la venta.", ok: false };

  let changed = false, net = 0, total = 0;
  const upd: { id: string; row: Record<string, unknown> }[] = [];
  for (const l of lines) {
    const p = (k: string) => `l_${l.id}_${k}`;
    const desc = g(p("description")).trim();
    if (!desc) return { error: `Renglón ${l.line_no}: la descripción no puede quedar vacía.`, ok: false };
    const q = num(`Renglón ${l.line_no}, cantidad`).safeParse(g(p("quantity")));
    const up = num(`Renglón ${l.line_no}, precio`, 0).safeParse(g(p("unit_price")));
    const nt = num(`Renglón ${l.line_no}, neto`).safeParse(g(p("net_total")));
    const tt = num(`Renglón ${l.line_no}, total`).safeParse(g(p("total")));
    for (const r of [q, up, nt, tt]) if (!r.success) return { error: r.error.issues[0].message, ok: false };
    if (!q.success || !up.success || !nt.success || !tt.success) continue;
    if (q.data === 0) return { error: `Renglón ${l.line_no}: la cantidad no puede ser cero.`, ok: false };
    if (Math.abs(q.data - Number(l.quantity)) > 0.00005 || Math.abs(up.data - Number(l.unit_price)) > 0.00005 ||
        Math.abs(nt.data - Number(l.net_total)) > 0.004 || Math.abs(tt.data - Number(l.total)) > 0.004) changed = true;
    net += nt.data; total += tt.data;
    upd.push({ id: l.id as string, row: { description: desc, code_text: g(p("code")).trim() || null, quantity: q.data, unit_price: up.data, net_total: nt.data, total: tt.data } });
  }
  if (changed && !h.data.confirm_amounts) return { error: "Cambiaste cantidades o importes: tildá la confirmación para guardar.", ok: false };

  for (const u of upd) {
    const { error } = await supabase.from("sale_lines").update(u.row).eq("id", u.id);
    if (error) return { error: `No se pudo guardar un renglón: ${error.message}`, ok: false };
  }
  const { error } = await supabase.from("sales").update({
    customer_id: h.data.customer_id, sale_date: h.data.sale_date, status: h.data.status, notes: h.data.notes,
    net_total: Math.round(net * 100) / 100, total: Math.round(total * 100) / 100,
  }).eq("id", saleId);
  if (error) return { error: `No se pudo guardar la venta: ${error.message}`, ok: false };
  revalidatePath("/ventas");
  return { error: null, ok: true };
}
