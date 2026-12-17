"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";

const text = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);
const canCreate = (p: Set<string>) => p.has("logistics.create") || p.has("sales.update");

export async function createRemitoAction(saleId: string, fd: FormData): Promise<void> {
  const back = (m: string) => redirect(`/ventas/${saleId}/remito?err=${encodeURIComponent(m)}`);
  const perms = await getMyPermissions();
  if (!canCreate(perms)) back("Tu usuario no tiene permiso para crear remitos.");
  const lines: { sale_line_id: string; quantity: number; observations: string; description: string }[] = [];
  for (const [k, v] of fd.entries()) {
    const m = /^q_([0-9a-f-]{36})$/i.exec(k);
    if (!m) continue;
    const raw = String(v).trim();
    if (raw === "") continue;
    const n = Number(raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw);
    if (!Number.isFinite(n) || n < 0) back("Revisá las cantidades: tienen que ser números positivos.");
    if (n === 0) continue;
    lines.push({ sale_line_id: m[1], quantity: n, observations: text(fd, `o_${m[1]}`, 200), description: text(fd, `d_${m[1]}`, 300) });
  }
  if (!lines.length) back("Poné cantidad en al menos un producto.");
  const dateRaw = text(fd, "issue_date", 10);
  const pk = text(fd, "packages", 6);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_remito", {
    p_sale_id: saleId, p_issue_date: /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : null,
    p_address: text(fd, "address", 300), p_contact: text(fd, "contact", 200),
    p_packages: /^\d+$/.test(pk) ? Number(pk) : null, p_notes: text(fd, "notes", 1000), p_lines: lines,
    p_warehouse: /^[0-9a-f-]{36}$/i.test(text(fd, "warehouse", 36)) ? text(fd, "warehouse", 36) : null,
  });
  if (error) back(error.message.slice(0, 220));
  revalidatePath(`/ventas/${saleId}`);
  redirect(`/remitos/${(data as { id: string }).id}`);
}

export async function cancelRemitoAction(id: string, fd: FormData): Promise<void> {
  const perms = await getMyPermissions();
  if (!(perms.has("logistics.update") || perms.has("sales.update"))) redirect(`/remitos/${id}?err=${encodeURIComponent("Tu usuario no tiene permiso para anular remitos.")}`);
  if (fd.get("confirm") !== "on") redirect(`/remitos/${id}?err=${encodeURIComponent("Tildá la confirmación para anular.")}`);
  const supabase = await createClient();
  const { data, error } = await supabase.from("remitos").update({ status: "cancelled" }).eq("id", id).eq("status", "issued").select("sale_id").maybeSingle();
  if (error || !data) redirect(`/remitos/${id}?err=${encodeURIComponent("No se pudo anular el remito.")}`);
  revalidatePath(`/ventas/${data.sale_id}`);
  redirect(`/remitos/${id}`);
}
