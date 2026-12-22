import { NextResponse } from "next/server";
import { createClient } from "@/shared/lib/supabase/server";
import { cleanQuery } from "@/shared/ui/list-kit";

type Row = { variant_id: string; code: string; name: string; status: string; kind: string; color: string | null; product_code: string | null; product_name: string | null; vat_sale_rate: number | null; vat_purchase_rate: number | null; sale_unit: string | null; supplier_name: string | null };

/**
 * Busqueda de productos para las lineas. Por defecto devuelve un producto por fila y,
 * si tiene colores, la lista `colors` para elegir (cada color es una variante con su codigo y stock).
 * Con flat=1 devuelve cada variante por separado.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = cleanQuery(url.searchParams.get("q") ?? undefined);
  const flat = url.searchParams.get("flat") === "1";
  if (q.length < 2) return NextResponse.json([]);
  const supabase = await createClient();
  const cols = "variant_id,code,name,status,kind,color,product_code,product_name,vat_sale_rate,vat_purchase_rate,sale_unit,supplier_name";
  const { data } = await supabase.from("v_product_list").select(cols)
    .neq("status", "inactive").or(`name.ilike.%${q}%,code.ilike.%${q}%,product_name.ilike.%${q}%`).order("status").order("name").limit(flat ? 15 : 60);
  let rows = (data ?? []) as Row[];

  if (!flat) {
    // Traer los hermanos de color de los productos encontrados, aunque el nombre del color no coincida con la busqueda.
    const pcodes = [...new Set(rows.map((r) => r.product_code).filter((c): c is string => !!c))];
    if (pcodes.length) {
      const { data: sib } = await supabase.from("v_product_list").select(cols).neq("status", "inactive").in("product_code", pcodes).order("code");
      const seen = new Set(rows.map((r) => r.variant_id));
      rows = [...rows, ...((sib ?? []) as Row[]).filter((r) => !seen.has(r.variant_id))];
    }
  }

  // Precio de venta vigente (sin IVA) de la lista general, si el usuario puede ver las listas de precios.
  const ids = rows.map((r) => r.variant_id);
  const { data: pr } = ids.length ? await supabase.from("v_current_prices").select("variant_id,price").eq("list_code", "VENTA").in("variant_id", ids) : { data: [] };
  const price = new Map((pr ?? []).map((x) => [x.variant_id as string, Number(x.price)]));
  const withPrice = rows.map((r) => ({ ...r, sale_price: price.get(r.variant_id) ?? null }));
  if (flat) return NextResponse.json(withPrice);

  const groups = new Map<string, typeof withPrice>();
  for (const r of withPrice) {
    const k = r.product_code ?? r.variant_id;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const out = [...groups.values()].slice(0, 15).map((g) => {
    const sorted = [...g].sort((a, b) => (a.color ? 1 : 0) - (b.color ? 1 : 0) || a.code.localeCompare(b.code));
    const base = sorted[0];
    const colors = g.length > 1
      ? sorted.map((v) => ({ variant_id: v.variant_id, code: v.code, name: v.name, color: v.color, sale_price: v.sale_price }))
      : undefined;
    return { ...base, name: g.length > 1 && base.product_name ? base.product_name : base.name, colors };
  });
  return NextResponse.json(out);
}
