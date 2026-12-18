"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { parsePolicyText, type ParsedPolicy } from "./pdf-parse";
import type { FormState } from "@/shared/ui/edit-form";

const uuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);
const txt = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));
const optDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida.").or(z.literal("")).transform((v) => (v === "" ? null : v));
const reqDate = (label: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `${label}: elegí una fecha.`);
const dec = (label: string, required = false) => z.string().trim().transform((v) => (v.includes(",") ? v.replace(/\./g, "").replace(",", ".") : v))
  .refine((v) => (v === "" ? !required : Number.isFinite(Number(v)) && Number(v) >= 0), `${label}: poné un número válido.`).transform((v) => (v === "" ? null : Number(v)));
const digits = (label: string, len: number[], required = false) => z.string().trim().transform((v) => v.replace(/[-.\s]/g, ""))
  .refine((v) => (v === "" ? !required : /^\d+$/.test(v) && len.includes(v.length)), `${label}: revisá el número.`).transform((v) => (v === "" ? null : v));
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });

const policy = z.object({
  insurer_id: z.string().uuid("Elegí la aseguradora."), policy_number: txt(60), endorsement: txt(60),
  workflow: z.enum(["solicitada", "en_tramite", "emitida", "anulada"]),
  site_name: z.string().trim().min(1, "Poné el nombre de la obra.").max(160), location: txt(200),
  place_id: z.string().uuid().or(z.literal("")).transform((v) => (v === "" ? null : v)),
  architect_text: txt(120), valid_from: reqDate("Desde"), valid_to: reqDate("Hasta"),
  activity: txt(120), coverage_scope: txt(200),
  sum_insured_per_person: dec("Suma por persona", true), medical_sum: dec("Gastos médicos"),
  legacy_persons: z.string().trim().refine((v) => v === "" || /^\d{1,3}$/.test(v), "Cantidad de personas inválida.").transform((v) => (v === "" ? null : Number(v))),
  premium_total: dec("Premio total"), payment_due: optDate, paid_on: optDate, notes: txt(4000),
}).refine((v) => v.valid_to >= v.valid_from, { message: "La fecha de fin no puede ser anterior al inicio.", path: ["valid_to"] });
const readPolicy = (fd: FormData) => policy.safeParse(Object.fromEntries(Object.keys(policy.shape).map((k) => [k, String(fd.get(k) ?? "")])));

export async function createPolicyAction(_p: FormState, fd: FormData): Promise<FormState> {
  if (!(await getMyPermissions()).has("insurance.create")) return { error: "Tu usuario no tiene permiso para cargar seguros.", ok: false };
  const parsed = readPolicy(fd);
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.from("insurance_policies").insert(parsed.data).select("id").single();
  if (error || !data) return { error: "No se pudo crear el seguro.", ok: false };
  revalidatePath("/seguros");
  redirect(`/seguros/${data.id}`);
}

export async function updatePolicyAction(id: string, _p: FormState, fd: FormData): Promise<FormState> {
  if (!uuid(id) || !(await getMyPermissions()).has("insurance.update")) return { error: "Tu usuario no tiene permiso para editar seguros.", ok: false };
  const parsed = readPolicy(fd);
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };
  const supabase = await createClient();
  const { error } = await supabase.from("insurance_policies").update(parsed.data).eq("id", id);
  if (error) return { error: "No se pudo guardar.", ok: false };
  revalidatePath(`/seguros/${id}`); revalidatePath("/seguros");
  return { error: null, ok: true };
}

/** Suma personas a la nómina (varias a la vez, tildadas en la lista). */
export async function addInsuredAction(policyId: string, fd: FormData): Promise<void> {
  if (!uuid(policyId) || !(await getMyPermissions()).has("insurance.update")) return;
  const ids = fd.getAll("worker").map(String).filter(uuid);
  if (!ids.length) return;
  const supabase = await createClient();
  await supabase.from("insurance_insured").upsert(ids.map((w) => ({ policy_id: policyId, worker_id: w, added_on: today(), removed_on: null })), { onConflict: "policy_id,worker_id" });
  revalidatePath(`/seguros/${policyId}`);
}

/** Saca a una persona de la nómina: queda la fecha de baja, no se borra. */
export async function removeInsuredAction(policyId: string, insuredId: string): Promise<void> {
  if (!uuid(policyId) || !uuid(insuredId) || !(await getMyPermissions()).has("insurance.update")) return;
  const supabase = await createClient();
  await supabase.from("insurance_insured").update({ removed_on: today() }).eq("id", insuredId).eq("policy_id", policyId);
  revalidatePath(`/seguros/${policyId}`);
}

export async function addNoRepeatAction(policyId: string, fd: FormData): Promise<void> {
  if (!uuid(policyId) || !(await getMyPermissions()).has("insurance.update")) return;
  const name = String(fd.get("name") ?? "").trim().slice(0, 160);
  const cuit = digits("CUIT", [11]).safeParse(String(fd.get("cuit") ?? ""));
  if (!name || !cuit.success) return;
  const supabase = await createClient();
  await supabase.from("insurance_no_repeat").insert({ policy_id: policyId, name, cuit: cuit.data });
  revalidatePath(`/seguros/${policyId}`);
}

export async function removeNoRepeatAction(policyId: string, rowId: string): Promise<void> {
  if (!uuid(policyId) || !uuid(rowId) || !(await getMyPermissions()).has("insurance.update")) return;
  const supabase = await createClient();
  await supabase.from("insurance_no_repeat").delete().eq("id", rowId).eq("policy_id", policyId);
  revalidatePath(`/seguros/${policyId}`);
}

// ===== Personal =====
const worker = z.object({
  first_name: z.string().trim().min(1, "Poné el nombre.").max(100), last_name: z.string().trim().min(1, "Poné el apellido.").max(100),
  dni: digits("DNI", [6, 7, 8, 9], true), cuit: digits("CUIT", [11]), birth_date: optDate,
  team_id: z.string().uuid().or(z.literal("")).transform((v) => (v === "" ? null : v)),
  job_text: txt(80), coverage: z.enum(["ap", "art", "a_confirmar"]), notes: txt(2000),
});
const readWorker = (fd: FormData) => worker.safeParse(Object.fromEntries(Object.keys(worker.shape).map((k) => [k, String(fd.get(k) ?? "")])));
const dupMsg = "Ya hay una persona cargada con ese DNI.";

export async function createWorkerAction(_p: FormState, fd: FormData): Promise<FormState> {
  if (!(await getMyPermissions()).has("workers.create")) return { error: "Tu usuario no tiene permiso para cargar personal.", ok: false };
  const parsed = readWorker(fd);
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.from("workers").insert({ ...parsed.data, is_active: true }).select("id").single();
  if (error || !data) return { error: error?.code === "23505" ? dupMsg : "No se pudo guardar.", ok: false };
  revalidatePath("/personal");
  redirect(`/personal/${data.id}`);
}

export async function updateWorkerAction(id: string, _p: FormState, fd: FormData): Promise<FormState> {
  if (!uuid(id) || !(await getMyPermissions()).has("workers.update")) return { error: "Tu usuario no tiene permiso para editar personal.", ok: false };
  const parsed = readWorker(fd);
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };
  const supabase = await createClient();
  const { error } = await supabase.from("workers").update({ ...parsed.data, is_active: fd.get("is_active") === "on" }).eq("id", id);
  if (error) return { error: error.code === "23505" ? dupMsg : "No se pudo guardar.", ok: false };
  revalidatePath("/personal"); revalidatePath(`/personal/${id}`);
  return { error: null, ok: true };
}

// ===== Andamios =====
const assign = z.object({
  site_name: z.string().trim().min(1, "Poné la obra.").max(160), location: txt(200), kind: z.enum(["andamio", "volquete"]),
  quantity: z.string().trim().transform((v) => v.replace(",", ".")).refine((v) => Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) <= 999, "Cantidad inválida.").transform(Number),
  from_date: optDate, to_date: optDate, notes: txt(2000),
});

export async function addScaffoldAction(_p: FormState, fd: FormData): Promise<FormState> {
  if (!(await getMyPermissions()).has("scaffolds.update")) return { error: "Tu usuario no tiene permiso para cargar andamios.", ok: false };
  const parsed = assign.safeParse(Object.fromEntries(Object.keys(assign.shape).map((k) => [k, String(fd.get(k) ?? "")])));
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };
  const supabase = await createClient();
  const { error } = await supabase.from("scaffold_assignments").insert(parsed.data);
  if (error) return { error: "No se pudo guardar.", ok: false };
  revalidatePath("/andamios");
  return { error: null, ok: true };
}

export async function returnScaffoldAction(id: string): Promise<void> {
  if (!uuid(id) || !(await getMyPermissions()).has("scaffolds.update")) return;
  const supabase = await createClient();
  await supabase.from("scaffold_assignments").update({ returned_on: today() }).eq("id", id);
  revalidatePath("/andamios");
}

export async function setScaffoldTotalAction(fd: FormData): Promise<void> {
  if (!(await getMyPermissions()).has("scaffolds.update")) return;
  const total = Number(String(fd.get("total") ?? "").replace(",", "."));
  if (!Number.isFinite(total) || total < 0 || total > 999) return;
  const supabase = await createClient();
  await supabase.from("scaffold_inventory").update({ total_qty: total }).eq("item", "Andamio (cuerpos)");
  revalidatePath("/andamios");
}

// ===== Solicitar seguro / Crear seguro (emitido) =====
const request = z.object({
  insurer_id: z.string().uuid("Elegí la aseguradora."),
  site_name: z.string().trim().min(1, "Poné el nombre de la obra.").max(160), location: txt(200),
  place_id: z.string().uuid().or(z.literal("")).transform((v) => (v === "" ? null : v)),
  architect_text: txt(120), valid_from: reqDate("Desde"), valid_to: reqDate("Hasta"),
  sum_insured_per_person: dec("Suma por persona", true), notes: txt(4000),
}).refine((v) => v.valid_to >= v.valid_from, { message: "La fecha de fin no puede ser anterior al inicio.", path: ["valid_to"] });

export async function requestPolicyAction(_p: FormState, fd: FormData): Promise<FormState> {
  if (!(await getMyPermissions()).has("insurance.create")) return { error: "Tu usuario no tiene permiso para solicitar seguros.", ok: false };
  const parsed = request.safeParse(Object.fromEntries(Object.keys(request.shape).map((k) => [k, String(fd.get(k) ?? "")])));
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };
  const workers = [...new Set(fd.getAll("worker").map(String).filter(uuid))];
  if (workers.length === 0) return { error: "Elegí al menos una persona para el seguro.", ok: false };
  const supabase = await createClient();
  const { data, error } = await supabase.from("insurance_policies").insert({ ...parsed.data, workflow: "solicitada" }).select("id").single();
  if (error || !data) return { error: "No se pudo guardar la solicitud.", ok: false };
  const { error: e2 } = await supabase.from("insurance_insured").insert(workers.map((w) => ({ policy_id: data.id, worker_id: w, added_on: parsed.data.valid_from })));
  if (e2) return { error: "Se guardó la solicitud pero no se pudo cargar la nómina. Agregala desde la ficha.", ok: false };
  revalidatePath("/seguros");
  redirect(`/seguros/${data.id}`);
}

const MAX_FILE = 4 * 1024 * 1024;
const issue = z.object({
  request_id: z.string().uuid("Elegí la solicitud que se emitió."),
  insurer_id: z.string().uuid("Elegí la aseguradora."),
  policy_number: z.string().trim().min(1, "Poné el número de póliza.").max(60), endorsement: txt(60),
  valid_from: reqDate("Desde"), valid_to: reqDate("Hasta"),
  premium_total: dec("Premio total"), payment_due: optDate, paid_on: optDate,
  medical_sum: dec("Gastos médicos"), activity: txt(120), coverage_scope: txt(200),
}).refine((v) => v.valid_to >= v.valid_from, { message: "La fecha de fin no puede ser anterior al inicio.", path: ["valid_to"] });

/** Convierte una solicitud en seguro emitido: completa los datos de la póliza y adjunta el PDF. */
export async function issuePolicyAction(_p: FormState, fd: FormData): Promise<FormState> {
  if (!(await getMyPermissions()).has("insurance.update")) return { error: "Tu usuario no tiene permiso para crear seguros.", ok: false };
  const parsed = issue.safeParse(Object.fromEntries(Object.keys(issue.shape).map((k) => [k, String(fd.get(k) ?? "")])));
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Adjuntá el PDF del seguro.", ok: false };
  if (file.size > MAX_FILE) return { error: "El archivo pesa más de 4 MB. Comprimilo e intentá de nuevo.", ok: false };
  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  const types: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };
  if (!types[ext]) return { error: "Solo se aceptan PDF, JPG o PNG.", ok: false };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const head = String.fromCharCode(...bytes.slice(0, 4));
  const okType = ext === "pdf" ? head === "%PDF" : ext === "png" ? head.startsWith("\x89PNG") : bytes[0] === 0xff && bytes[1] === 0xd8;
  if (!okType) return { error: "El contenido del archivo no coincide con su tipo.", ok: false };
  const { request_id: id, ...patch } = parsed.data;
  const supabase = await createClient();
  const { data: cur } = await supabase.from("insurance_policies").select("id,workflow").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!cur || !["solicitada", "en_tramite"].includes(cur.workflow as string)) return { error: "Esa solicitud ya no está pendiente.", ok: false };
  const safe = file.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80) || `seguro.${ext}`;
  const path = `${id}/${Date.now()}-${safe}`;
  const up = await supabase.storage.from("insurance-files").upload(path, bytes, { contentType: types[ext], upsert: false });
  if (up.error) return { error: `No se pudo subir el archivo: ${up.error.message}`, ok: false };
  const { error: e1 } = await supabase.from("insurance_files").insert({ policy_id: id, kind: "poliza", file_path: path, file_name: file.name });
  if (e1) return { error: "Se subió el archivo pero no se pudo asociar a la póliza.", ok: false };
  const { error: e2 } = await supabase.from("insurance_policies").update({ ...patch, workflow: "emitida" }).eq("id", id);
  if (e2) return { error: "No se pudo guardar la póliza.", ok: false };
  revalidatePath("/seguros");
  redirect(`/seguros/${id}`);
}

export async function setWorkflowAction(id: string, workflow: string): Promise<void> {
  if (!uuid(id) || !["solicitada", "en_tramite"].includes(workflow) || !(await getMyPermissions()).has("insurance.update")) return;
  const supabase = await createClient();
  await supabase.from("insurance_policies").update({ workflow }).eq("id", id).in("workflow", ["solicitada", "en_tramite"]);
  revalidatePath(`/seguros/${id}`); revalidatePath("/seguros");
}

/** Lee el PDF de la póliza y devuelve los datos que encuentra, para completar el formulario. No guarda nada. */
export async function parsePolicyPdfAction(fd: FormData): Promise<{ error: string | null; data: ParsedPolicy | null }> {
  if (!(await getMyPermissions()).has("insurance.update")) return { error: "Tu usuario no tiene permiso para crear seguros.", data: null };
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Elegí un archivo.", data: null };
  if (file.size > MAX_FILE) return { error: "El archivo pesa más de 4 MB.", data: null };
  if (!/\.pdf$/i.test(file.name)) return { error: "Solo se pueden leer PDF. Podés cargar los datos a mano.", data: null };
  try {
    const { getDocumentProxy, extractText } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
    const { text } = await extractText(pdf, { mergePages: true });
    const data = parsePolicyText(text);
    if (Object.keys(data).length === 0) return { error: "No pude reconocer datos en este PDF. Completalos a mano.", data: null };
    return { error: null, data };
  } catch {
    return { error: "No pude leer el PDF. Completá los datos a mano.", data: null };
  }
}

/** Elimina un seguro de la lista (queda guardado en el historial, no se borra de la base). */
export async function deletePolicyAction(id: string, fd: FormData): Promise<void> {
  if (!uuid(id) || !(await getMyPermissions()).has("insurance.update")) return;
  if (fd.get("confirm") !== "on") redirect(`/seguros/${id}?err=${encodeURIComponent("Tildá la confirmación para eliminar el seguro.")}`);
  const supabase = await createClient();
  await supabase.from("insurance_policies").update({ deleted_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/seguros");
  redirect("/seguros");
}

// ===== Barrios =====
const place = z.object({
  name: z.string().trim().min(1, "Poné el nombre del barrio.").max(120), cuit: digits("CUIT", [11]),
  min_sum_insured: dec("Suma mínima"), requirements: txt(2000),
});
const readPlace = (fd: FormData) => place.safeParse(Object.fromEntries(Object.keys(place.shape).map((k) => [k, String(fd.get(k) ?? "")])));

export async function savePlaceAction(id: string | null, _p: FormState, fd: FormData): Promise<FormState> {
  if (!(await getMyPermissions()).has("insurance.update")) return { error: "Tu usuario no tiene permiso para editar barrios.", ok: false };
  const parsed = readPlace(fd);
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };
  const row = { ...parsed.data, requires_no_repeat: fd.get("requires_no_repeat") === "on" };
  const supabase = await createClient();
  const { error } = id && uuid(id) ? await supabase.from("insurance_places").update(row).eq("id", id) : await supabase.from("insurance_places").insert(row);
  if (error) return { error: error.code === "23505" ? "Ya hay un barrio con ese nombre." : "No se pudo guardar.", ok: false };
  revalidatePath("/seguros/barrios"); revalidatePath("/seguros/nueva");
  return { error: null, ok: true };
}
