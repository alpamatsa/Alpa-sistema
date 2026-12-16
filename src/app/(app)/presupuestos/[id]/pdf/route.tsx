import { Document, Page, Text, View, StyleSheet, renderToBuffer } from "@react-pdf/renderer";
import { NextResponse } from "next/server";
import { COMPANY } from "@/shared/config/company";
import { money, quoteTotals } from "@/modules/quotes/calc";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";

export const runtime = "nodejs";
type Row = Record<string, string | number | null>;

const s = StyleSheet.create({
  page: { padding: 28, fontSize: 8.5, fontFamily: "Helvetica", color: "#111" },
  head: { flexDirection: "row", borderBottom: "1pt solid #111", paddingBottom: 8 },
  co: { flex: 1 }, coName: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  x: { width: 36, height: 36, border: "1pt solid #111", alignItems: "center", justifyContent: "center", marginHorizontal: 12 },
  xl: { fontSize: 20, fontFamily: "Helvetica-Bold" },
  doc: { flex: 1, alignItems: "flex-end" }, docT: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  box: { border: "1pt solid #999", padding: 6, marginTop: 8 },
  row: { flexDirection: "row", marginBottom: 2 }, k: { width: 70, fontFamily: "Helvetica-Bold" },
  th: { flexDirection: "row", backgroundColor: "#00638E", color: "#fff", paddingVertical: 4, marginTop: 10, fontFamily: "Helvetica-Bold" },
  tr: { flexDirection: "row", paddingVertical: 3, borderBottom: "0.5pt solid #ccc" },
  c1: { width: 52, paddingHorizontal: 3 }, c2: { flex: 1, paddingHorizontal: 3 }, c3: { width: 34, textAlign: "right", paddingHorizontal: 3 },
  c4: { width: 62, textAlign: "right", paddingHorizontal: 3 }, c5: { width: 36, textAlign: "right", paddingHorizontal: 3 },
  c6: { width: 62, textAlign: "right", paddingHorizontal: 3 }, c7: { width: 34, textAlign: "right", paddingHorizontal: 3 }, c8: { width: 66, textAlign: "right", paddingHorizontal: 3 },
  tot: { marginTop: 10, alignSelf: "flex-end", width: 220 }, totRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 2 },
  totFinal: { flexDirection: "row", justifyContent: "space-between", borderTop: "1pt solid #111", paddingTop: 3, marginTop: 3, fontFamily: "Helvetica-Bold", fontSize: 10 },
  h: { fontFamily: "Helvetica-Bold", marginTop: 10, marginBottom: 2 },
  pg: { position: "absolute", bottom: 14, right: 28, fontSize: 8, color: "#555" },
});
const d = (v: unknown) => (typeof v === "string" && v ? v.split("-").reverse().join("/") : "");
const m = (n: unknown) => `$ ${money(Number(n ?? 0))}`;
const pct = (n: unknown) => `${Number(n).toLocaleString("es-AR")}%`;
const cuit = (c: unknown) => { const x = String(c ?? ""); return x.length === 11 ? `${x.slice(0, 2)}-${x.slice(2, 10)}-${x.slice(10)}` : x; };

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  if (!(await getMyPermissions()).has("quotes.read")) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  const supabase = await createClient();
  const [{ data: q }, { data: lines }] = await Promise.all([
    supabase.from("v_quote_list").select("*").eq("id", id).maybeSingle(),
    supabase.from("quote_lines").select("line_no,code_text,description,quantity,unit_price,discount_pct,vat_rate").eq("quote_id", id).order("line_no"),
  ]);
  if (!q || !lines?.length) return NextResponse.json({ error: "Presupuesto sin detalle" }, { status: 404 });
  const r = q as Row;
  const ls = lines as Row[];
  let vatCond: string | null = null;
  if (r.customer_id) {
    const { data: p } = await supabase.from("v_party_list").select("vat_condition").eq("party_id", String(r.customer_id)).maybeSingle();
    vatCond = (p?.vat_condition as string | null) ?? null;
  }
  const t = quoteTotals(ls.map((l) => ({ quantity: Number(l.quantity), unitPrice: Number(l.unit_price), discountPct: Number(l.discount_pct), vatRate: Number(l.vat_rate) })));
  const num = String(r.number).padStart(8, "0");

  const pdf = (
    <Document title={`Presupuesto ${num}`} author={COMPANY.name}>
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <View style={s.co}><Text style={s.coName}>{COMPANY.name}</Text><Text>{COMPANY.address}</Text><Text>Tel: {COMPANY.phone}</Text><Text>{COMPANY.email}</Text></View>
          <View style={s.x}><Text style={s.xl}>X</Text></View>
          <View style={s.doc}><Text style={s.docT}>PRESUPUESTO {num}</Text><Text>Fecha de Emisión: {d(r.issue_date)}</Text><Text>Fecha de Vto.: {d(r.valid_until)}</Text></View>
        </View>
        <View style={s.box}>
          {([["Cliente", r.customer_name], ["CUIT", cuit(r.customer_tax_id_text)], ["Cond. IVA", vatCond], ["Categoría", r.category_text], ["Vendedor", r.salesperson_text],
            ["Domicilio", [r.address_text, r.locality_text, r.province_text].filter(Boolean).join(", ")], ["Teléfono", r.phone_text]] as const)
            .filter(([, v]) => v).map(([k, v]) => <View key={k} style={s.row}><Text style={s.k}>{k}:</Text><Text>{String(v)}</Text></View>)}
        </View>
        <View style={s.th} fixed>
          <Text style={s.c1}>Código</Text><Text style={s.c2}>Descripción</Text><Text style={s.c3}>Cant.</Text><Text style={s.c4}>Precio Unit.</Text>
          <Text style={s.c5}>% Bonif.</Text><Text style={s.c6}>Subtotal</Text><Text style={s.c7}>IVA</Text><Text style={s.c8}>Subt. c/IVA</Text>
        </View>
        {ls.map((l) => {
          const net = Number(l.quantity) * Number(l.unit_price) * (1 - Number(l.discount_pct) / 100);
          return (
            <View key={String(l.line_no)} style={s.tr} wrap={false}>
              <Text style={s.c1}>{String(l.code_text ?? "")}</Text><Text style={s.c2}>{String(l.description)}</Text>
              <Text style={s.c3}>{Number(l.quantity).toLocaleString("es-AR")}</Text><Text style={s.c4}>{m(l.unit_price)}</Text>
              <Text style={s.c5}>{pct(l.discount_pct)}</Text><Text style={s.c6}>{m(net)}</Text><Text style={s.c7}>{pct(l.vat_rate)}</Text>
              <Text style={s.c8}>{m(net * (1 + Number(l.vat_rate) / 100))}</Text>
            </View>
          );
        })}
        <View style={s.tot} wrap={false}>
          <View style={s.totRow}><Text>Importe Neto Gravado</Text><Text>{m(t.net)}</Text></View>
          {t.byVat.filter(([rate]) => rate > 0).map(([rate, v]) => <View key={rate} style={s.totRow}><Text>IVA {String(rate).replace(".", ",")}%</Text><Text>{m(v.vat)}</Text></View>)}
          <View style={s.totFinal}><Text>Total Presupuesto</Text><Text>{m(t.total)}</Text></View>
        </View>
        {r.customer_note ? <View wrap={false}><Text style={s.h}>Observaciones</Text><Text>{String(r.customer_note)}</Text></View> : null}
        {r.payment_terms_text ? <View wrap={false}><Text style={s.h}>Formas de Pago</Text><Text>{String(r.payment_terms_text)}</Text></View> : null}
        {r.shipping_terms_text ? <View wrap={false}><Text style={s.h}>Métodos de Envíos</Text><Text>{String(r.shipping_terms_text)}</Text></View> : null}
        <Text style={s.pg} fixed render={({ pageNumber, totalPages }) => `Pág ${pageNumber}/${totalPages}`} />
      </Page>
    </Document>
  );
  const buf = await renderToBuffer(pdf);
  return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="Presupuesto-${num}.pdf"` } });
}
