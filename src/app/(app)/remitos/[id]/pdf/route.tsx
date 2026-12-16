import { Document, Page, Text, View, StyleSheet, renderToBuffer } from "@react-pdf/renderer";
import { NextResponse } from "next/server";
import { COMPANY } from "@/shared/config/company";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";

export const runtime = "nodejs";

const s = StyleSheet.create({
  page: { padding: 28, paddingBottom: 40, fontSize: 9, fontFamily: "Helvetica", color: "#111" },
  head: { flexDirection: "row", borderBottom: "1pt solid #111", paddingBottom: 8 },
  co: { flex: 1 }, coName: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  x: { width: 36, height: 36, border: "1pt solid #111", alignItems: "center", justifyContent: "center", marginHorizontal: 12 },
  xl: { fontSize: 20, fontFamily: "Helvetica-Bold" },
  doc: { flex: 1, alignItems: "flex-end" }, docT: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  box: { border: "1pt solid #999", padding: 6, marginTop: 8 },
  row: { flexDirection: "row", marginBottom: 2 }, k: { width: 90, fontFamily: "Helvetica-Bold" },
  th: { flexDirection: "row", backgroundColor: "#00638E", color: "#fff", paddingVertical: 4, marginTop: 10, fontFamily: "Helvetica-Bold" },
  tr: { flexDirection: "row", paddingVertical: 4, borderBottom: "0.5pt solid #ccc" },
  c1: { width: 70, paddingHorizontal: 3 }, c2: { flex: 1, paddingHorizontal: 3 }, c3: { width: 140, paddingHorizontal: 3 }, c4: { width: 55, textAlign: "right", paddingHorizontal: 3 },
  bultos: { marginTop: 10, fontFamily: "Helvetica-Bold" },
  sign: { marginTop: 36, borderTop: "1pt solid #111", paddingTop: 6 },
  signRow: { flexDirection: "row", gap: 12, marginTop: 22 }, signCell: { flex: 1, borderTop: "0.5pt solid #555", paddingTop: 3, fontSize: 8 },
  pg: { position: "absolute", bottom: 14, right: 28, fontSize: 8, color: "#555" },
});
const d = (v: unknown) => (typeof v === "string" && v ? v.split("-").reverse().join("/") : "");
const cuit = (c: unknown) => { const x = String(c ?? ""); return x.length === 11 ? `${x.slice(0, 2)}-${x.slice(2, 10)}-${x.slice(10)}` : x; };

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const perms = await getMyPermissions();
  if (!(perms.has("logistics.read") || perms.has("sales.read"))) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  const supabase = await createClient();
  const { data: r } = await supabase.from("remitos").select("number,sale_id,issue_date,delivery_address,contact_text,packages,notes,status").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!r) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const [{ data: lines }, { data: sale }] = await Promise.all([
    supabase.from("remito_lines").select("line_no,code_text,description,quantity,observations").eq("remito_id", id).order("line_no"),
    supabase.from("v_sale_list").select("customer_id,customer_name").eq("id", r.sale_id).maybeSingle(),
  ]);
  let p: Record<string, string | null> | null = null;
  if (sale?.customer_id) {
    const { data } = await supabase.from("v_party_list").select("cuit,vat_condition,contact_phone,contact_mobile").eq("party_id", sale.customer_id).maybeSingle();
    p = data as Record<string, string | null> | null;
  }
  const num = String(r.number).padStart(8, "0");
  const total = (lines ?? []).reduce((a, l) => a + Number(l.quantity), 0);
  const pdf = (
    <Document title={`Remito ${num}`} author={COMPANY.name}>
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <View style={s.co}><Text style={s.coName}>{COMPANY.name}</Text><Text>{COMPANY.address}</Text><Text>Tel: {COMPANY.phone}</Text><Text>{COMPANY.email}</Text></View>
          <View style={s.x}><Text style={s.xl}>X</Text></View>
          <View style={s.doc}><Text style={s.docT}>REMITO</Text><Text>Nro. Remito: {num}</Text><Text>Fecha de Emisión: {d(r.issue_date)}</Text>{r.status === "cancelled" && <Text style={{ fontFamily: "Helvetica-Bold" }}>ANULADO</Text>}</View>
        </View>
        <View style={s.box}>
          {([["Cliente", sale?.customer_name], ["Cond. IVA", p?.vat_condition], ["Teléfono", p?.contact_mobile ?? p?.contact_phone], ["CUIT", cuit(p?.cuit)], ["Contacto", r.contact_text], ["Domicilio de entrega", r.delivery_address]] as const)
            .filter(([, v]) => v).map(([k, v]) => <View key={k} style={s.row}><Text style={s.k}>{k}:</Text><Text style={{ flex: 1 }}>{String(v)}</Text></View>)}
        </View>
        <View style={s.th} fixed><Text style={s.c1}>Código</Text><Text style={s.c2}>Productos</Text><Text style={s.c3}>Observaciones</Text><Text style={s.c4}>Cantidad</Text></View>
        {(lines ?? []).map((l) => (
          <View key={l.line_no as number} style={s.tr} wrap={false}>
            <Text style={s.c1}>{String(l.code_text ?? "")}</Text><Text style={s.c2}>{String(l.description)}</Text><Text style={s.c3}>{String(l.observations ?? "")}</Text>
            <Text style={s.c4}>{Number(l.quantity).toLocaleString("es-AR", { maximumFractionDigits: 4 })}</Text>
          </View>
        ))}
        <Text style={s.bultos}>Total Bultos: {r.packages ?? "—"}   ·   Total unidades: {total.toLocaleString("es-AR", { maximumFractionDigits: 4 })}</Text>
        {r.notes ? <View wrap={false} style={{ marginTop: 8 }}><Text style={{ fontFamily: "Helvetica-Bold" }}>Observaciones</Text><Text>{r.notes}</Text></View> : null}
        <View style={s.sign} wrap={false}>
          <Text style={{ fontFamily: "Helvetica-Bold" }}>RECIBIDO</Text>
          <View style={s.signRow}><Text style={s.signCell}>Firma</Text><Text style={s.signCell}>Aclaración</Text><Text style={s.signCell}>DNI</Text><Text style={s.signCell}>Fecha</Text></View>
        </View>
        <Text style={s.pg} fixed render={({ pageNumber, totalPages }) => `Pág ${pageNumber}/${totalPages}`} />
      </Page>
    </Document>
  );
  const buf = await renderToBuffer(pdf);
  return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="Remito-${num}.pdf"` } });
}
