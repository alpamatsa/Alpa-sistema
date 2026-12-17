"use server";

import { revalidatePath } from "next/cache";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import type { FormState } from "@/shared/ui/edit-form";

const MAX = 4 * 1024 * 1024;
const TYPES: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };

/** Valida y sube el archivo a Storage y lo asocia al comprobante. Devuelve un mensaje de error o null. */
export async function storePurchaseFile(docId: string, file: File): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(docId)) return "Comprobante inválido.";
  if (file.size === 0) return "El archivo está vacío.";
  if (file.size > MAX) return "El archivo pesa más de 4 MB. Comprimilo o subí una foto más liviana.";
  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  const type = TYPES[ext];
  if (!type) return "Solo se aceptan PDF, JPG o PNG.";
  const bytes = new Uint8Array(await file.arrayBuffer());
  const head = String.fromCharCode(...bytes.slice(0, 4));
  const ok = type === "application/pdf" ? head === "%PDF" : type === "image/png" ? head.startsWith("\x89PNG") : bytes[0] === 0xff && bytes[1] === 0xd8;
  if (!ok) return "El contenido del archivo no coincide con su tipo.";
  const safe = file.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80) || `factura.${ext}`;
  const path = `${docId}/${Date.now()}-${safe}`;
  const supabase = await createClient();
  const { error } = await supabase.storage.from("purchase-files").upload(path, bytes, { contentType: type, upsert: false });
  if (error) return `No se pudo subir el archivo: ${error.message}`;
  const { error: e2 } = await supabase.rpc("attach_purchase_file", { p_doc: docId, p_path: path, p_name: file.name });
  return e2 ? `Se subió el archivo pero no se pudo asociar: ${e2.message}` : null;
}

export async function uploadPurchaseFileAction(docId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const perms = await getMyPermissions();
  if (!perms.has("purchases.update") && !perms.has("purchases.create")) return { error: "Tu usuario no tiene permiso para adjuntar archivos.", ok: false };
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Elegí un archivo.", ok: false };
  const err = await storePurchaseFile(docId, file);
  if (err) return { error: err, ok: false };
  revalidatePath(`/compras/${docId}`);
  return { error: null, ok: true };
}
