"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import type { FormState } from "@/shared/ui/edit-form";

export async function moveProjectAction(id: string, stageId: string, position: number): Promise<{ error: string | null }> {
  if (!(await getMyPermissions()).has("projects.update")) return { error: "Tu usuario no tiene permiso para mover obras." };
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f-]{36}$/i.test(stageId) || !Number.isFinite(position)) return { error: "Datos inválidos." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("move_project", { p_id: id, p_stage: stageId, p_position: position });
  if (error) return { error: "No se pudo mover la obra." };
  revalidatePath("/obras");
  return { error: null };
}

const txt = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));
const url = z.string().trim().max(500).refine((v) => v === "" || /^https?:\/\//i.test(v), "Los links tienen que empezar con http:// o https://.").transform((v) => (v === "" ? null : v));
const schema = z.object({
  title: z.string().trim().min(1, "La obra necesita un nombre.").max(160),
  stage_id: z.string().uuid("Elegí la etapa."),
  customer_name_text: txt(160), phone: txt(60), address: txt(300), maps_url: url, drive_url: url,
  installer_team: txt(300), details: txt(8000),
  due_at: z.string().trim().refine((v) => v === "" || !Number.isNaN(Date.parse(v)), "Fecha inválida.").transform((v) => (v === "" ? null : new Date(`${v}:00-03:00`).toISOString())),
  installer_cost: z.string().trim().transform((v) => (v.includes(",") ? v.replace(/\./g, "").replace(",", ".") : v)).refine((v) => v === "" || (Number.isFinite(Number(v)) && Number(v) >= 0), "El costo tiene que ser un número.").transform((v) => (v === "" ? null : Number(v))),
  assignees: z.string().trim().max(300).transform((v) => v.split(",").map((x) => x.trim()).filter(Boolean)),
});

function read(fd: FormData) {
  const raw = Object.fromEntries(["title", "stage_id", "customer_name_text", "phone", "address", "maps_url", "drive_url", "installer_team", "details", "due_at", "installer_cost", "assignees"].map((k) => [k, String(fd.get(k) ?? "")]));
  const parsed = schema.safeParse(raw);
  const labels = fd.getAll("label").map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  return { parsed, labels };
}

async function setLabels(supabase: Awaited<ReturnType<typeof createClient>>, id: string, labels: string[]) {
  await supabase.from("project_label_links").delete().eq("project_id", id);
  if (labels.length) await supabase.from("project_label_links").insert(labels.map((l) => ({ project_id: id, label_id: l })));
}

export async function createProjectAction(boardId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await getMyPermissions()).has("projects.create")) return { error: "Tu usuario no tiene permiso para crear obras.", ok: false };
  const { parsed, labels } = read(fd);
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: last } = await supabase.from("projects").select("position").eq("stage_id", parsed.data.stage_id).is("deleted_at", null).order("position", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase.from("projects").insert({ ...parsed.data, board_id: boardId, position: Number(last?.position ?? 0) + 1000, created_by: user?.id ?? null }).select("id").single();
  if (error || !data) return { error: "No se pudo crear la obra.", ok: false };
  await setLabels(supabase, data.id as string, labels);
  revalidatePath("/obras");
  redirect(`/obras/${data.id}`);
}

export async function updateProjectAction(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  if (!(await getMyPermissions()).has("projects.update")) return { error: "Tu usuario no tiene permiso para editar obras.", ok: false };
  const { parsed, labels } = read(fd);
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };
  const supabase = await createClient();
  const { data: cur } = await supabase.from("projects").select("stage_id,board_id").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!cur) return { error: "No se encontró la obra.", ok: false };
  const { stage_id, ...rest } = parsed.data;
  const { error } = await supabase.from("projects").update(rest).eq("id", id);
  if (error) return { error: "No se pudo guardar la obra.", ok: false };
  if (stage_id !== cur.stage_id) {
    const { error: e2 } = await supabase.rpc("move_project", { p_id: id, p_stage: stage_id, p_position: Date.now() });
    if (e2) return { error: "Se guardó la obra, pero no se pudo cambiar la etapa.", ok: false };
  }
  await setLabels(supabase, id, labels);
  revalidatePath("/obras");
  return { error: null, ok: true };
}

export async function deleteProjectAction(id: string, fd: FormData): Promise<void> {
  if (!(await getMyPermissions()).has("projects.delete")) redirect(`/obras/${id}`);
  if (fd.get("confirm") !== "on") redirect(`/obras/${id}`);
  const supabase = await createClient();
  await supabase.from("projects").update({ deleted_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/obras");
  redirect("/obras");
}
