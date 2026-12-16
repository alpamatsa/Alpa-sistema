import { createClient } from "@/shared/lib/supabase/server";
import { PAGE_SIZE } from "@/shared/ui/list-kit";

export type PartyRow = {
  party_id: string; name: string; code: string | null; cuit: string | null; vat_condition: string | null;
  party_type: string | null; missing: string[]; category: string | null; rubros: string[]; contacts: number;
};

/** Lista paginada de clientes o proveedores: una sola consulta a la vista v_party_list. */
export async function listParties(kind: "customer" | "supplier", q: string, page: number, onlyIncomplete: boolean) {
  const supabase = await createClient();
  const from = (page - 1) * PAGE_SIZE;
  let query = supabase.from("v_party_list")
    .select("party_id,name,party_type,cuit,vat_condition,customer_code,supplier_code,category_name,rubros,contacts,missing", { count: "exact" })
    .eq(kind === "customer" ? "is_customer" : "is_supplier", true)
    .order("name").range(from, from + PAGE_SIZE - 1);
  if (q) query = query.ilike("name", `%${q}%`);
  if (onlyIncomplete) query = query.not("missing", "eq", "{}");
  const { data, count, error } = await query;
  if (error) return { error: error.message, rows: [] as PartyRow[], total: 0 };

  const rows: PartyRow[] = (data ?? []).map((r) => ({
    party_id: r.party_id as string, name: r.name as string,
    code: ((kind === "customer" ? r.customer_code : r.supplier_code) as string | null) ?? null,
    cuit: (r.cuit as string | null) ?? null, vat_condition: (r.vat_condition as string | null) ?? null,
    party_type: (r.party_type as string | null) ?? null, missing: (r.missing as string[] | null) ?? [],
    category: (r.category_name as string | null) ?? null, rubros: (r.rubros as string[] | null) ?? [],
    contacts: Number(r.contacts ?? 0),
  }));
  return { error: null, rows, total: count ?? 0 };
}
