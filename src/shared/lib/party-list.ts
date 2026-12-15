import { createClient } from "@/shared/lib/supabase/server";
import { PAGE_SIZE } from "@/shared/ui/list-kit";

export type PartyRow = {
  party_id: string; name: string; code: string | null; cuit: string | null; vat_condition: string | null;
  party_type: string | null; missing: string[]; category: string | null; rubros: string[]; contacts: number;
};

/** Lista paginada de clientes o proveedores, con codigo, datos faltantes y categoria. */
export async function listParties(kind: "customer" | "supplier", q: string, page: number, onlyIncomplete: boolean) {
  const supabase = await createClient();
  const from = (page - 1) * PAGE_SIZE;
  let query = supabase.from("v_party_data_quality")
    .select("party_id,name,missing", { count: "exact" })
    .eq(kind === "customer" ? "is_customer" : "is_supplier", true)
    .order("name").range(from, from + PAGE_SIZE - 1);
  if (q) query = query.ilike("name", `%${q}%`);
  if (onlyIncomplete) query = query.not("missing", "eq", "{}");
  const { data, count, error } = await query;
  if (error) return { error: error.message, rows: [] as PartyRow[], total: 0 };

  const ids = (data ?? []).map((r) => r.party_id as string);
  if (ids.length === 0) return { error: null, rows: [] as PartyRow[], total: count ?? 0 };

  const profileTable = kind === "customer" ? "customer_profiles" : "supplier_profiles";
  const [{ data: parties }, { data: profiles }, { data: contacts }] = await Promise.all([
    supabase.from("parties").select("id,cuit,vat_condition,party_type").in("id", ids),
    supabase.from(profileTable).select("*").in("party_id", ids),
    supabase.from("party_contacts").select("party_id").is("deleted_at", null).in("party_id", ids),
  ]);
  const catIds = kind === "supplier"
    ? [...new Set((profiles ?? []).map((p) => (p as { category_id?: string | null }).category_id).filter(Boolean))] as string[]
    : [];
  const { data: cats } = catIds.length
    ? await supabase.from("party_categories").select("id,name").in("id", catIds)
    : { data: [] as { id: string; name: string }[] };

  const { data: rub } = kind === "supplier"
    ? await supabase.from("v_supplier_rubros").select("supplier_id,rubros").in("supplier_id", ids)
    : { data: [] as { supplier_id: string; rubros: string[] }[] };
  const rMap = new Map((rub ?? []).map((x) => [x.supplier_id as string, (x.rubros as string[]) ?? []]));

  const pMap = new Map((parties ?? []).map((p) => [p.id as string, p]));
  const prMap = new Map((profiles ?? []).map((p) => [(p as { party_id: string }).party_id, p as { code: string | null; category_id?: string | null }]));
  const cMap = new Map((cats ?? []).map((c) => [c.id as string, c.name as string]));
  const nContacts = new Map<string, number>();
  (contacts ?? []).forEach((c) => nContacts.set(c.party_id as string, (nContacts.get(c.party_id as string) ?? 0) + 1));

  const rows: PartyRow[] = (data ?? []).map((r) => {
    const p = pMap.get(r.party_id as string); const pr = prMap.get(r.party_id as string);
    return {
      party_id: r.party_id as string, name: r.name as string, code: pr?.code ?? null,
      cuit: (p?.cuit as string | null) ?? null, vat_condition: (p?.vat_condition as string | null) ?? null,
      party_type: (p?.party_type as string | null) ?? null, missing: (r.missing as string[]) ?? [],
      category: pr?.category_id ? cMap.get(pr.category_id) ?? null : null, rubros: rMap.get(r.party_id as string) ?? [], contacts: nContacts.get(r.party_id as string) ?? 0,
    };
  });
  return { error: null, rows, total: count ?? 0 };
}
