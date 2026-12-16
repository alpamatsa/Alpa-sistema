"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import type { FormState } from "@/shared/ui/edit-form";

const txt = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));
const schema = z.object({
  expense_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Poné una fecha válida."),
  status: z.enum(["paid", "pending"], "Elegí el estado."),
  category_id: z.string().uuid("Elegí la categoría."),
  subcategory: txt(120),
  description: txt(500),
  payment_method_id: z.string().uuid().or(z.literal("")).transform((v) => (v === "" ? null : v)),
  amount: z.string().trim().transform((v) => (v.includes(",") ? v.replace(/\./g, "").replace(",", ".") : v))
    .refine((v) => v !== "" && Number.isFinite(Number(v)) && Number(v) > 0, "Poné un monto mayor a cero.").transform(Number),
  currency_code: z.enum(["ARS", "USD"], "Elegí la moneda."),
  currency_confirmed: z.boolean(),
}) as unknown as z.ZodType<Record<string, unknown>>;

function read(fd: FormData) {
  const raw: Record<string, unknown> = Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));
  raw.currency_confirmed = fd.get("currency_confirmed") === "on";
  return schema.safeParse(raw);
}

const DB_ERR = "No se pudo guardar. Si elegiste una categoría de sueldos, tu usuario necesita el permiso correspondiente.";

export async function createExpenseAction(_prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await getMyPermissions()).has("expenses.create")) return { error: "Tu usuario no tiene permiso para crear gastos.", ok: false };
  const p = read(fd);
  if (!p.success) return { error: p.error.issues[0].message, ok: false };
  const supabase = await createClient();
  const { data: u } = await supabase.auth.getUser();
  const { error } = await supabase.from("expenses").insert({ ...p.data, source_system: "alpa", created_by: u.user?.id ?? null });
  if (error) return { error: DB_ERR, ok: false };
  revalidatePath("/gastos");
  redirect("/gastos");
}

export async function updateExpenseAction(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await getMyPermissions()).has("expenses.update")) return { error: "Tu usuario no tiene permiso para editar gastos.", ok: false };
  const p = read(fd);
  if (!p.success) return { error: p.error.issues[0].message, ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.from("expenses").update(p.data).eq("id", id).is("deleted_at", null).select("id");
  if (error) return { error: DB_ERR, ok: false };
  if (!data?.length) return { error: "No se encontró el gasto (o no tenés permiso para verlo).", ok: false };
  revalidatePath("/gastos");
  return { error: null, ok: true };
}

/** Baja logica: el gasto deja de aparecer pero queda guardado y auditado. */
export async function deleteExpenseAction(id: string, fd: FormData): Promise<void> {
  if (!(await getMyPermissions()).has("expenses.delete")) redirect(`/gastos/${id}`);
  if (fd.get("confirm") !== "on") redirect(`/gastos/${id}?err=confirmar`);
  const supabase = await createClient();
  await supabase.from("expenses").update({ deleted_at: new Date().toISOString() }).eq("id", id).is("deleted_at", null);
  revalidatePath("/gastos");
  redirect("/gastos");
}
