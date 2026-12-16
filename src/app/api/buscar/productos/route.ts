import { NextResponse } from "next/server";
import { createClient } from "@/shared/lib/supabase/server";
import { cleanQuery } from "@/shared/ui/list-kit";

/** Busqueda de productos (variantes) para las lineas de un presupuesto. */
export async function GET(req: Request) {
  const q = cleanQuery(new URL(req.url).searchParams.get("q") ?? undefined);
  if (q.length < 2) return NextResponse.json([]);
  const supabase = await createClient();
  const { data } = await supabase.from("v_product_list")
    .select("variant_id,code,name,status,kind,vat_sale_rate,vat_purchase_rate,sale_unit,supplier_name")
    .neq("status", "inactive").or(`name.ilike.%${q}%,code.ilike.%${q}%`).order("status").order("name").limit(15);
  return NextResponse.json(data ?? []);
}
