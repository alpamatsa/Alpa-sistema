"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";

export async function createMovementAction(fd: FormData): Promise<void> {
  const back = (m: string) => redirect(`/stock/nuevo?err=${encodeURIComponent(m)}`);
  const perms = await getMyPermissions();
  if (!(perms.has("stock.create") || perms.has("stock.adjust"))) back("Tu usuario no tiene permiso para cargar movimientos.");
  const type = String(fd.get("type") ?? "");
  if (!["in", "out", "adjustment"].includes(type)) back("Elegí el tipo de movimiento.");
  if (type === "adjustment" && !perms.has("stock.adjust")) back("Los ajustes necesitan un permiso especial.");
  const code = String(fd.get("code") ?? "").trim();
  const raw = String(fd.get("quantity") ?? "").trim();
  const n = Number(raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw);
  if (!Number.isFinite(n) || n === 0) back("Poné una cantidad distinta de cero.");
  if (type !== "adjustment" && n < 0) back("En entradas y salidas la cantidad va en positivo; el tipo define si suma o resta.");
  if (fd.get("confirm") !== "on") back("Tildá la confirmación para registrar el movimiento.");
  const date = String(fd.get("date") ?? "");
  const supabase = await createClient();
  const { data: v } = await supabase.from("product_variants").select("id,name").eq("code", code).is("deleted_at", null).maybeSingle();
  if (!v) back(`No existe un producto con el código ${code || "(vacío)"}.`);
  const { error } = await supabase.from("stock_movements").insert({
    warehouse_id: String(fd.get("warehouse") ?? ""), variant_id: v!.id, movement_type: type,
    quantity: type === "out" ? -Math.abs(n) : type === "in" ? Math.abs(n) : n,
    movement_date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
    notes: String(fd.get("notes") ?? "").trim().slice(0, 500) || null, source_type: "manual",
  });
  if (error) back("No se pudo registrar el movimiento: " + error.message.slice(0, 150));
  revalidatePath("/stock");
  redirect("/stock/movimientos");
}
