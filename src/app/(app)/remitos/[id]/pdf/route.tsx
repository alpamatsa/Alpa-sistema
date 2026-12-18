import { Document, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { NextResponse } from "next/server";
import { COMPANY } from "@/shared/config/company";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { DocHeader, DocPage, Emision, Field, Grid, PageFoot, PartyBox, TotalsBox, cuitFmt, dash, fecha, splitCode, st, type Col } from "@/shared/pdf/alpa-doc";

export const runtime = "nodejs";

/** Remito en PDF, con el formato de Contagram: sin precios, con total de bultos y recuadro de "Recibido". */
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
  const COLS: Col[] = [{ key: "code", head: "Código", w: 63, left: true }, { key: "desc", head: "Productos", w: 322, left: true }, { key: "obs", head: "Observaciones", w: 322, left: true }, { key: "qty", head: "Cantidad", w: 84, align: "right" }];
  const rows = (lines ?? []).map((l) => ({ code: splitCode(l.code_text), desc: String(l.description), obs: String(l.observations ?? ""), qty: Number(l.quantity).toLocaleString("es-AR", { maximumFractionDigits: 4 }) }));
  const bultos = r.packages ?? total;

  const pdf = (
    <Document title={`Remito ${num}`} author={COMPANY.name}>
      <DocPage>
        <View style={st.body}>
          <DocHeader title="REMITO" lines={<>
            <Text style={[st.b, { marginTop: 30, fontSize: 8.5 }]}>Nro. Remito: <Text>{num}</Text></Text>
            <Emision value={fecha(r.issue_date)} top={8} />
            {r.status === "cancelled" && <Text style={[st.b, { marginTop: 8, fontSize: 12 }]}>ANULADO</Text>}</>} />
          <PartyBox
            left={<><Field label="Apellido y Nombre / Razón Social:" value={dash(sale?.customer_name)} /><Field label="Teléfono:" value={dash(p?.contact_mobile ?? p?.contact_phone)} />
              <View style={{ marginTop: 6 }}><Field label="Persona Contacto:" w={90} value={dash(r.contact_text)} /></View></>}
            right={<><View style={{ height: 18 }}><Field label="Condición IVA:" value={dash(p?.vat_condition)} /></View><View style={{ height: 18 }}><Field label="CUIT:" value={dash(cuitFmt(p?.cuit))} /></View>
              <Field label="Domicilio De Entrega:" value={dash(r.delivery_address)} /></>} />
          <Grid cols={COLS} rows={rows} />
        </View>
        <View style={{ marginBottom: 14 }}><TotalsBox width={183} rows={[{ label: "Total Bultos:", value: String(bultos), bold: true }]} /></View>
        {r.notes ? <View style={st.box} wrap={false}><Text><Text style={st.b}>Observaciones: </Text>{r.notes}</Text></View> : null}
        <View style={[st.box, { paddingBottom: 6 }]} wrap={false}>
          <Text style={[st.b, { fontSize: 9.5, marginLeft: 6 }]}>RECIBIDO</Text>
          <Text style={{ marginLeft: 20, marginTop: 4 }}>Firma: .................................... Aclaración: ......................................... DNI: ...................................... Fecha: ....................</Text>
        </View>
        <PageFoot />
      </DocPage>
    </Document>
  );
  const buf = await renderToBuffer(pdf);
  return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="Remito-${num}.pdf"` } });
}
