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
  // Precio de venta vigente (sin IVA) de la lista general, si el usuario puede ver las listas de precios.
  const rows = data ?? [];
  const ids = rows.map((r) => r.variant_id as string);
  const { data: pr } = ids.length ? await supabase.from("v_current_prices").select("variant_id,price").eq("list_code", "VENTA").in("variant_id", ids) : { data: [] };
  const price = new Map((pr ?? []).map((x) => [x.variant_id as string, Number(x.price)]));
  return NextResponse.json(rows.map((r) => ({ ...r, sale_price: price.get(r.variant_id as string) ?? null })));
}
