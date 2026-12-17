import { NextResponse } from "next/server";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { cleanQuery } from "@/shared/ui/list-kit";

/** Busqueda de ventas (por numero o cliente) para vincular una obra. Devuelve tambien los datos del cliente para autocompletar. */
export async function GET(req: Request) {
  const q = cleanQuery(new URL(req.url).searchParams.get("q") ?? undefined);
  if (q.length < 1 || !(await getMyPermissions()).has("sales.read")) return NextResponse.json([]);
  const supabase = await createClient();
  let query = supabase.from("v_sale_list").select("id,number,sale_date,customer_id,customer_name,total,currency_code").order("number", { ascending: false }).limit(10);
  query = /^\d+$/.test(q) ? query.or(`number.eq.${Number(q)},customer_name.ilike.%${q}%`) : q.length < 2 ? query.eq("number", -1) : query.ilike("customer_name", `%${q}%`);
  const { data: sales } = await query;
  const ids = (sales ?? []).map((s) => s.id as string);
  const { data: extra } = ids.length ? await supabase.from("sales").select("id,quote_id,quotes(number,address_text,locality_text,province_text,phone_text)").in("id", ids) : { data: [] };
  const by = new Map((extra ?? []).map((e) => [e.id as string, e]));
  const out = (sales ?? []).map((s) => {
    const e = by.get(s.id as string);
    const qt = (e?.quotes as unknown as { number: number; address_text: string | null; locality_text: string | null; province_text: string | null; phone_text: string | null } | null) ?? null;
    return {
      id: s.id, number: s.number, date: s.sale_date, customer_id: s.customer_id, customer_name: s.customer_name, total: s.total, currency: s.currency_code,
      quote_number: qt?.number ?? null, phone: qt?.phone_text ?? null,
      address: qt ? [qt.address_text, qt.locality_text, qt.province_text].filter(Boolean).join(", ") || null : null,
    };
  });
  return NextResponse.json(out);
}
