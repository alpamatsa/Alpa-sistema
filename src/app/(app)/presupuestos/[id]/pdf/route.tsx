import { Document, View, renderToBuffer } from "@react-pdf/renderer";
import { NextResponse } from "next/server";
import { COMPANY } from "@/shared/config/company";
import { quoteTotals } from "@/modules/quotes/calc";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { DocHeader, DocPage, Emision, Field, Grid, PageFoot, PartyBox, TextBox, TotalsBox, cuitFmt, dash, fecha, pctTxt, peso, splitCode, st, type Col } from "@/shared/pdf/alpa-doc";

export const runtime = "nodejs";
type Row = Record<string, string | number | null>;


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

  const COLS: Col[] = [
    { key: "code", head: "Código", w: 55, left: true }, { key: "desc", head: "Descripción", w: 325, left: true }, { key: "qty", head: "Cant.", w: 41, align: "right" },
    { key: "price", head: "Precio Unit.", w: 84, align: "right" }, { key: "bonif", head: "% Bonif.", w: 69, align: "right" }, { key: "sub", head: "Subtotal", w: 82, align: "right" },
    { key: "iva", head: "Alicuota\nIVA", w: 53, align: "right" }, { key: "subiva", head: "Subtotal c/IVA", w: 82, align: "right" }];
  const rows = ls.map((l) => {
    const net = Number(l.quantity) * Number(l.unit_price) * (1 - Number(l.discount_pct) / 100);
    return { code: splitCode(l.code_text), desc: String(l.description), qty: Number(l.quantity).toLocaleString("es-AR"), price: peso(l.unit_price), bonif: pctTxt(Number(l.discount_pct)),
      sub: peso(net), iva: pctTxt(Number(l.vat_rate)), subiva: peso(net * (1 + Number(l.vat_rate) / 100)) };
  });
  const untaxed = t.byVat.find(([rate]) => rate === 0)?.[1].base ?? 0;
  const dom = `${dash(r.address_text)} - ${[r.locality_text, r.province_text].filter(Boolean).join(" - ") || "-"}`;
  const tot = [...(untaxed > 0 ? [{ label: "Importe Neto No Gravado", value: peso(untaxed) }] : []), { label: "Importe Neto Gravado", value: peso(t.net - untaxed) },
    ...t.byVat.filter(([rate]) => rate > 0).map(([rate, v]) => ({ label: `IVA ${String(rate).replace(".", ",")}%`, value: peso(v.vat) })), { label: "Total Presupuesto", value: peso(t.total), bold: true }];

  const pdf = (
    <Document title={`Presupuesto ${num}`} author={COMPANY.name}>
      <DocPage>
        <View style={st.body}>
          <DocHeader title={`PRESUPUESTO ${num}`} lines={<Emision value={fecha(r.issue_date)} />} vtoLabel="Fecha de Vto. del Presupuesto:" vtoValue={fecha(r.valid_until)} />
          <PartyBox
            left={<><Field label="Cliente:" w={50} value={dash(r.customer_name)} /><Field label="Nombre:" w={50} value="-" /><Field label="Apellido:" w={50} value="-" /><Field label="Teléfono:" w={50} value={dash(r.phone_text)} /><Field label="Domicilio:" w={50} value={dom} /></>}
            right={<><Field label="CUIT:" value={dash(cuitFmt(r.customer_tax_id_text))} /><Field label="Condición IVA:" value={dash(vatCond)} /><Field label="Categoría:" w={70} value={dash(r.category_text)} /><Field label="Vendedor:" w={70} value={dash(r.salesperson_text)} /></>} />
          <Grid cols={COLS} rows={rows} />
        </View>
        <TotalsBox rows={tot} />
        {r.customer_note ? <TextBox label="Observaciones" text={String(r.customer_note)} /> : null}
        {r.payment_terms_text ? <TextBox label="Formas de Pago" text={String(r.payment_terms_text)} /> : null}
        {r.shipping_terms_text ? <TextBox label="Métodos de Envíos" text={String(r.shipping_terms_text)} /> : null}
        <PageFoot />
      </DocPage>
    </Document>
  );
  const buf = await renderToBuffer(pdf);
  return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="Presupuesto-${num}.pdf"` } });
}
