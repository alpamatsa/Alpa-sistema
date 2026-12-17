import { Document, Page, Text, View, StyleSheet, renderToBuffer } from "@react-pdf/renderer";
import { NextResponse } from "next/server";
import { COMPANY } from "@/shared/config/company";
import { money } from "@/modules/quotes/calc";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";

export const runtime = "nodejs";
type Row = Record<string, string | number | null>;

const s = StyleSheet.create({
  page: { padding: 28, fontSize: 9, fontFamily: "Helvetica", color: "#111" },
  head: { flexDirection: "row", borderBottom: "1pt solid #111", paddingBottom: 8 },
  co: { flex: 1 }, coName: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  doc: { flex: 1, alignItems: "flex-end" }, docT: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  box: { border: "1pt solid #999", padding: 6, marginTop: 8 },
  row: { flexDirection: "row", marginBottom: 2 }, k: { width: 70, fontFamily: "Helvetica-Bold" },
  th: { flexDirection: "row", backgroundColor: "#00638E", color: "#fff", paddingVertical: 4, marginTop: 10, fontFamily: "Helvetica-Bold" },
  tr: { flexDirection: "row", paddingVertical: 3, borderBottom: "0.5pt solid #ccc" },
  c1: { width: 60, paddingHorizontal: 3 }, c2: { flex: 1, paddingHorizontal: 3 }, c3: { width: 44, textAlign: "right", paddingHorizontal: 3 },
  c4: { width: 78, textAlign: "right", paddingHorizontal: 3 }, c5: { width: 84, textAlign: "right", paddingHorizontal: 3 },
  tot: { marginTop: 10, alignSelf: "flex-end", width: 220 }, totRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 2 },
  totFinal: { flexDirection: "row", justifyContent: "space-between", borderTop: "1pt solid #111", paddingTop: 3, marginTop: 3, fontFamily: "Helvetica-Bold", fontSize: 10 },
  h: { fontFamily: "Helvetica-Bold", marginTop: 10, marginBottom: 2 },
  pg: { position: "absolute", bottom: 14, right: 28, fontSize: 8, color: "#555" },
});
const d = (v: unknown) => (typeof v === "string" && v ? v.slice(0, 10).split("-").reverse().join("/") : "");
const m = (n: unknown, cur: unknown) => `${cur === "USD" ? "US$" : "$"} ${money(Number(n ?? 0))}`;

/** Detalle de una venta en PDF (sin costos ni margen: es para compartir con la obra). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  if (!(await getMyPermissions()).has("sales.read")) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  const supabase = await createClient();
  const [{ data: sale }, { data: lines }] = await Promise.all([
    supabase.from("sales").select("number,sale_date,voucher_type,customer_name_text,currency_code,net_total,total,notes").eq("id", id).is("deleted_at", null).maybeSingle(),
    supabase.from("sale_lines").select("line_no,code_text,description,quantity,unit_price,total").eq("sale_id", id).order("line_no"),
  ]);
  if (!sale) return NextResponse.json({ error: "Venta no encontrada" }, { status: 404 });
  const r = sale as Row;
  const ls = (lines ?? []) as Row[];
  const cur = r.currency_code;
  const pdf = (
    <Document title={`Detalle de venta ${r.number}`} author={COMPANY.name}>
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <View style={s.co}><Text style={s.coName}>{COMPANY.name}</Text><Text>{COMPANY.address}</Text><Text>Tel: {COMPANY.phone}</Text><Text>{COMPANY.email}</Text></View>
          <View style={s.doc}><Text style={s.docT}>DETALLE DE VENTA {String(r.number)}</Text><Text>Fecha: {d(r.sale_date)}</Text></View>
        </View>
        <View style={s.box}>
          {([["Cliente", r.customer_name_text], ["Comprobante", r.voucher_type]] as const).filter(([, v]) => v).map(([k, v]) => <View key={k} style={s.row}><Text style={s.k}>{k}:</Text><Text>{String(v)}</Text></View>)}
        </View>
        <View style={s.th} fixed>
          <Text style={s.c1}>Código</Text><Text style={s.c2}>Descripción</Text><Text style={s.c3}>Cant.</Text><Text style={s.c4}>Precio Unit.</Text><Text style={s.c5}>Total</Text>
        </View>
        {ls.map((l) => (
          <View key={String(l.line_no)} style={s.tr} wrap={false}>
            <Text style={s.c1}>{String(l.code_text ?? "")}</Text><Text style={s.c2}>{String(l.description)}</Text>
            <Text style={s.c3}>{Number(l.quantity).toLocaleString("es-AR")}</Text><Text style={s.c4}>{m(l.unit_price, cur)}</Text><Text style={s.c5}>{m(l.total, cur)}</Text>
          </View>
        ))}
        {ls.length === 0 && <Text style={{ marginTop: 10 }}>Esta venta no tiene renglones cargados.</Text>}
        <View style={s.tot} wrap={false}>
          <View style={s.totRow}><Text>Importe neto</Text><Text>{m(r.net_total, cur)}</Text></View>
          <View style={s.totFinal}><Text>Total</Text><Text>{m(r.total, cur)}</Text></View>
        </View>
        {r.notes ? <View wrap={false}><Text style={s.h}>Observaciones</Text><Text>{String(r.notes)}</Text></View> : null}
        <Text style={s.pg} fixed render={({ pageNumber, totalPages }) => `Pág ${pageNumber}/${totalPages}`} />
      </Page>
    </Document>
  );
  const buf = await renderToBuffer(pdf);
  return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="Venta-${r.number}.pdf"` } });
}
