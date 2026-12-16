"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";

const back = (kind: "ok" | "err", msg: string): never => redirect(`/usuarios?${kind}=${encodeURIComponent(msg)}`);
const txt = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));
const uuidOrNull = z.string().uuid().or(z.literal("")).transform((v) => (v === "" ? null : v));
async function guard() {
  if (!(await getMyPermissions()).has("users.update")) back("err", "Tu usuario no tiene permiso para administrar usuarios.");
}

export async function updateUserAction(userId: string, fd: FormData): Promise<void> {
  await guard();
  const p = z.object({ full_name: txt(120), role_id: uuidOrNull }).safeParse({ full_name: String(fd.get("full_name") ?? ""), role_id: String(fd.get("role_id") ?? "") });
  if (!p.success) return back("err", "Revisá los datos del usuario.");
  const supabase = await createClient();
  const { data: me } = await supabase.auth.getUser();
  const isSelf = me.user?.id === userId;
  const active = fd.get("is_active") === "on";
  if (isSelf && !active) return back("err", "No podés desactivar tu propio usuario.");
  const upd: Record<string, unknown> = { full_name: p.data.full_name };
  if (!isSelf) upd.is_active = active;
  const { error } = await supabase.from("profiles").update(upd).eq("id", userId);
  if (error) return back("err", "No se pudo guardar el usuario.");
  if (!isSelf) {
    const { error: e1 } = await supabase.from("user_roles").delete().eq("user_id", userId);
    if (e1) return back("err", "No se pudo cambiar el rol (los roles de acceso total solo los cambia un administrador general).");
    if (p.data.role_id) {
      const { error: e2 } = await supabase.from("user_roles").insert({ user_id: userId, role_id: p.data.role_id, created_by: me.user?.id ?? null });
      if (e2) return back("err", "No se pudo asignar el rol.");
    }
  }
  revalidatePath("/usuarios");
  back("ok", "Usuario guardado.");
}

const slotSchema = z.object({ label: z.string().trim().min(1, "El puesto necesita un nombre.").max(80), full_name: txt(120), email: txt(160), role_id: uuidOrNull, notes: txt(500) });

export async function updateSlotAction(id: string, fd: FormData): Promise<void> {
  await guard();
  const p = slotSchema.safeParse(Object.fromEntries(["label", "full_name", "email", "role_id", "notes"].map((k) => [k, String(fd.get(k) ?? "")])));
  if (!p.success) return back("err", p.error.issues[0].message);
  if (p.data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.data.email)) return back("err", "El mail no es válido.");
  const supabase = await createClient();
  const { error } = await supabase.from("staff_slots").update({ ...p.data, shared_email: fd.get("shared_email") === "on" }).eq("id", id).is("deleted_at", null);
  if (error) return back("err", error.code === "23505" ? "Ese mail ya está en otro puesto. Si es un mail compartido, tildá «Mail compartido»." : "No se pudo guardar el puesto.");
  revalidatePath("/usuarios");
  back("ok", "Puesto guardado.");
}

export async function addSlotAction(): Promise<void> {
  await guard();
  const supabase = await createClient();
  const { count } = await supabase.from("staff_slots").select("id", { count: "exact", head: true }).is("deleted_at", null);
  const { error } = await supabase.from("staff_slots").insert({ label: `Puesto ${(count ?? 0) + 2}`, sort_order: (count ?? 0) + 2 });
  if (error) return back("err", "No se pudo agregar el puesto.");
  revalidatePath("/usuarios");
  back("ok", "Puesto agregado.");
}

export async function removeSlotAction(id: string): Promise<void> {
  await guard();
  const supabase = await createClient();
  const { error } = await supabase.from("staff_slots").update({ deleted_at: new Date().toISOString() }).eq("id", id);
  if (error) return back("err", "No se pudo quitar el puesto.");
  revalidatePath("/usuarios");
  back("ok", "Puesto quitado.");
}
