import { NextResponse } from "next/server";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";

/** Abre la factura adjunta de una compra (enlace firmado de 60 segundos). Respeta los permisos del comprobante. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  if (!(await getMyPermissions()).has("purchases.read")) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  const supabase = await createClient();
  const { data: d } = await supabase.from("purchase_documents").select("file_path").eq("id", id).maybeSingle();
  if (!d?.file_path) return NextResponse.json({ error: "Esta compra no tiene archivo" }, { status: 404 });
  const { data, error } = await supabase.storage.from("purchase-files").createSignedUrl(d.file_path as string, 60);
  if (error || !data) return NextResponse.json({ error: "No se pudo abrir el archivo" }, { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
