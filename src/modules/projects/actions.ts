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
  customer_id: z.string().uuid().or(z.literal("")).transform((v) => (v === "" ? null : v)),
  sale_number: z.string().trim().regex(/^\d*$/, "El número de venta tiene que ser numérico."),
  quote_number: z.string().trim().regex(/^\d*$/, "El número de presupuesto tiene que ser numérico."),
  assignees: z.string().trim().max(300).transform((v) => v.split(",").map((x) => x.trim()).filter(Boolean)),
});

function read(fd: FormData) {
  const raw = Object.fromEntries(["title", "stage_id", "customer_name_text", "phone", "address", "maps_url", "drive_url", "installer_team", "details", "due_at", "installer_cost", "assignees", "customer_id", "sale_number", "quote_number"].map((k) => [k, String(fd.get(k) ?? "")]));
  raw.assignees = [...new Set([...fd.getAll("person").map(String), ...String(fd.get("assignees") ?? "").split(",")].map((x) => x.trim()).filter(Boolean))].join(",");
  const parsed = schema.safeParse(raw);
  const labels = fd.getAll("label").map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  return { parsed, labels };
}

async function resolveLinks(supabase: Awaited<ReturnType<typeof createClient>>, saleNumber: string, quoteNumber: string): Promise<{ sale_id: string | null; quote_id: string | null } | { error: string }> {
  let sale_id: string | null = null, quote_id: string | null = null;
  if (saleNumber) {
    const { data } = await supabase.from("sales").select("id").eq("number", Number(saleNumber)).is("deleted_at", null).maybeSingle();
    if (!data) return { error: `No existe la venta N° ${saleNumber} (o no tenés permiso para verla).` };
    sale_id = data.id as string;
  }
  if (quoteNumber) {
    const { data } = await supabase.from("quotes").select("id").eq("number", Number(quoteNumber)).is("deleted_at", null).maybeSingle();
    if (!data) return { error: `No existe el presupuesto N° ${quoteNumber} (o no tenés permiso para verlo).` };
    quote_id = data.id as string;
  }
  return { sale_id, quote_id };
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
  const { sale_number, quote_number, ...base } = parsed.data;
  const links = await resolveLinks(supabase, sale_number, quote_number);
  if ("error" in links) return { error: links.error, ok: false };
  const { data, error } = await supabase.from("projects").insert({ ...base, sale_id: links.sale_id, quote_id: links.quote_id, board_id: boardId, position: Number(last?.position ?? 0) + 1000, created_by: user?.id ?? null }).select("id").single();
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
  const { stage_id, sale_number, quote_number, ...rest } = parsed.data;
  const links = await resolveLinks(supabase, sale_number, quote_number);
  if ("error" in links) return { error: links.error, ok: false };
  const { error } = await supabase.from("projects").update({ ...rest, sale_id: links.sale_id, quote_id: links.quote_id }).eq("id", id);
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

// ---------- Checklists, comentarios, links y pase entre tableros (se usan desde la ficha) ----------
async function guardUpdate() { return (await getMyPermissions()).has("projects.update"); }
const uuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);
const clean = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max);

export async function addChecklistAction(projectId: string, fd: FormData): Promise<void> {
  const title = clean(fd.get("title"), 120);
  if (!uuid(projectId) || !title || !(await guardUpdate())) return;
  const supabase = await createClient();
  await supabase.from("project_checklists").insert({ project_id: projectId, title, sort_order: Date.now() % 2_000_000_000 });
  revalidatePath(`/obras/${projectId}`);
}
export async function removeChecklistAction(projectId: string, checklistId: string): Promise<void> {
  if (!uuid(projectId) || !uuid(checklistId) || !(await guardUpdate())) return;
  const supabase = await createClient();
  await supabase.from("project_checklist_items").delete().eq("checklist_id", checklistId);
  await supabase.from("project_checklists").delete().eq("id", checklistId).eq("project_id", projectId);
  revalidatePath(`/obras/${projectId}`);
}
export async function addItemAction(projectId: string, checklistId: string, fd: FormData): Promise<void> {
  const text = clean(fd.get("text"), 300);
  if (!uuid(projectId) || !uuid(checklistId) || !text || !(await guardUpdate())) return;
  const supabase = await createClient();
  await supabase.from("project_checklist_items").insert({ checklist_id: checklistId, text, sort_order: Date.now() % 2_000_000_000 });
  revalidatePath(`/obras/${projectId}`);
}
export async function toggleItemAction(projectId: string, itemId: string, done: boolean): Promise<void> {
  if (!uuid(projectId) || !uuid(itemId) || !(await guardUpdate())) return;
  const supabase = await createClient();
  await supabase.from("project_checklist_items").update({ done }).eq("id", itemId);
  revalidatePath(`/obras/${projectId}`);
}
export async function removeItemAction(projectId: string, itemId: string): Promise<void> {
  if (!uuid(projectId) || !uuid(itemId) || !(await guardUpdate())) return;
  const supabase = await createClient();
  await supabase.from("project_checklist_items").delete().eq("id", itemId);
  revalidatePath(`/obras/${projectId}`);
}

export async function addCommentAction(projectId: string, fd: FormData): Promise<void> {
  const body = clean(fd.get("body"), 4000);
  if (!uuid(projectId) || !body || !(await getMyPermissions()).has("projects.read")) return;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const { data: prof } = await supabase.from("profiles").select("full_name,email").eq("id", user.id).maybeSingle();
  await supabase.from("project_comments").insert({ project_id: projectId, body, created_by: user.id, created_by_name: prof?.full_name || prof?.email || null });
  revalidatePath(`/obras/${projectId}`);
}

export async function addLinkAction(projectId: string, fd: FormData): Promise<void> {
  const url = clean(fd.get("url"), 500), name = clean(fd.get("name"), 120) || url;
  if (!uuid(projectId) || !/^https?:\/\//i.test(url) || !(await guardUpdate())) return;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  await supabase.from("project_links").insert({ project_id: projectId, name, url, created_by: user?.id ?? null });
  revalidatePath(`/obras/${projectId}`);
}
export async function removeLinkAction(projectId: string, linkId: string): Promise<void> {
  if (!uuid(projectId) || !uuid(linkId) || !(await guardUpdate())) return;
  const supabase = await createClient();
  await supabase.from("project_links").delete().eq("id", linkId).eq("project_id", projectId);
  revalidatePath(`/obras/${projectId}`);
}

export async function copyToBoardAction(projectId: string, board: string): Promise<void> {
  if (!uuid(projectId) || !(await getMyPermissions()).has("projects.create")) return;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("copy_project_to_board", { p_id: projectId, p_board: board });
  if (error || !data) redirect(`/obras/${projectId}?err=${encodeURIComponent(error?.message.slice(0, 160) ?? "No se pudo pasar la obra.")}`);
  revalidatePath("/obras");
  redirect(`/obras/${data}`);
}
