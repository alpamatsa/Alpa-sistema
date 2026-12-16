import { NextResponse } from "next/server";
import { createClient } from "@/shared/lib/supabase/server";
import { cleanQuery } from "@/shared/ui/list-kit";

/** Busqueda de proveedores para el alta de compras. Respeta los permisos de quien consulta. */
export async function GET(req: Request) {
  const q = cleanQuery(new URL(req.url).searchParams.get("q") ?? undefined);
  if (q.length < 2) return NextResponse.json([]);
  const supabase = await createClient();
  const { data } = await supabase.from("v_party_list")
    .select("party_id,name,supplier_code,cuit,locality")
    .eq("is_supplier", true).or(`name.ilike.%${q}%,supplier_code.ilike.%${q}%,cuit.ilike.%${q}%`).order("name").limit(10);
  return NextResponse.json(data ?? []);
}
