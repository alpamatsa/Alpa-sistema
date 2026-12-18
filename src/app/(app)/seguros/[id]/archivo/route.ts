import { NextResponse } from "next/server";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";

/** Abre un archivo del seguro (enlace firmado de 60 segundos). Solo con permiso de seguros. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = new URL(req.url).searchParams.get("f") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f-]{36}$/i.test(f)) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  if (!(await getMyPermissions()).has("insurance.read")) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  const supabase = await createClient();
  const { data: row } = await supabase.from("insurance_files").select("file_path").eq("id", f).eq("policy_id", id).maybeSingle();
  if (!row) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const { data, error } = await supabase.storage.from("insurance-files").createSignedUrl(row.file_path as string, 60);
  if (error || !data) return NextResponse.json({ error: "No se pudo abrir el archivo" }, { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
