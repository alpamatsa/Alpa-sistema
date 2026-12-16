import { createClient } from "@/shared/lib/supabase/server";
import { PAGE_SIZE, cleanQuery } from "@/shared/ui/list-kit";

export type PartyRow = Record<string, string | number | boolean | string[] | null>;
export const PARTY_FILTERS = ["q", "codigo", "cuit", "tipo", "iva", "prov", "loc", "contacto", "falta", "rubro", "cat"] as const;
export type PartyFilters = Record<(typeof PARTY_FILTERS)[number], string>;

export function readPartyFilters(sp: Record<string, string | string[] | undefined>): PartyFilters {
  const f = Object.fromEntries(PARTY_FILTERS.map((k) => [k, cleanQuery(sp[k])])) as PartyFilters;
  f.cuit = f.cuit.replace(/\D/g, "");
  if (f.tipo !== "person" && f.tipo !== "company") f.tipo = "";
  return f;
}

/** Filtros de clientes/proveedores (los comparte la lista y la exportación a Excel). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyPartyFilters(query: any, kind: "customer" | "supplier", f: PartyFilters) {
  if (f.q) query = query.or(`name.ilike.%${f.q}%,customer_code.ilike.%${f.q}%,supplier_code.ilike.%${f.q}%,cuit.ilike.%${f.q}%`);
  if (f.codigo) query = query.ilike(kind === "customer" ? "customer_code" : "supplier_code", `%${f.codigo}%`);
  if (f.cuit) query = query.ilike("cuit", `%${f.cuit}%`);
  if (f.tipo) query = query.eq("party_type", f.tipo);
  if (f.iva) query = query.eq("vat_condition", f.iva);
  if (f.prov) query = query.eq("province", f.prov);
  if (f.loc) query = query.ilike("locality", `%${f.loc}%`);
  if (f.contacto) query = query.or(`contact_name.ilike.%${f.contacto}%,contact_email.ilike.%${f.contacto}%,contact_phone.ilike.%${f.contacto}%,contact_mobile.ilike.%${f.contacto}%`);
  if (f.falta === "any") query = query.not("missing", "eq", "{}");
  else if (f.falta) query = query.contains("missing", [f.falta]);
  if (f.rubro) query = query.contains("rubros", [f.rubro]);
  if (f.cat) query = query.eq("category_name", f.cat);
  return query;
}

/** Lista paginada de clientes o proveedores: una sola consulta a la vista v_party_list. */
export async function listParties(kind: "customer" | "supplier", f: PartyFilters, page: number) {
  const supabase = await createClient();
  const from = (page - 1) * PAGE_SIZE;
  let query = supabase.from("v_party_list").select("*", { count: "exact" })
    .eq(kind === "customer" ? "is_customer" : "is_supplier", true)
    .order("name").range(from, from + PAGE_SIZE - 1);
  query = applyPartyFilters(query, kind, f);
  const { data, count, error } = await query;
  if (error) return { error: error.message, rows: [] as PartyRow[], total: 0 };
  return { error: null, rows: (data ?? []) as PartyRow[], total: count ?? 0 };
}

/** Valores para los desplegables (proveedores: pocos; clientes: solo lo que tiene sentido listar). */
export async function partyOptions(kind: "customer" | "supplier") {
  if (kind === "customer") return { rubros: [] as string[], cats: [] as string[] };
  const supabase = await createClient();
  const { data } = await supabase.from("v_party_list").select("rubros,category_name").eq("is_supplier", true).limit(1000);
  const rubros = new Set<string>(); const cats = new Set<string>();
  for (const r of data ?? []) { (r.rubros as string[] | null)?.forEach((x) => rubros.add(x)); if (r.category_name) cats.add(r.category_name as string); }
  const s = (x: Set<string>) => [...x].sort((a, b) => a.localeCompare(b, "es"));
  return { rubros: s(rubros), cats: s(cats) };
}
