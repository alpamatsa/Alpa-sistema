import { Document, View, renderToBuffer } from "@react-pdf/renderer";
import { NextResponse } from "next/server";
import { COMPANY } from "@/shared/config/company";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { DocHeader, DocPage, Emision, Field, Grid, PageFoot, PartyBox, TextBox, TotalsBox, cuitFmt, dash, fecha, pctTxt, peso, splitCode, st, type Col } from "@/shared/pdf/alpa-doc";

export const runtime = "nodejs";
type Row = Record<string, string | number | null>;
const r2 = (n: number) => Math.round(n * 100) / 100;
const RATES = [0, 2.5, 5, 10.5, 21, 27];
const nearRate = (x: number) => RATES.reduce((b, c) => (Math.abs(c - x) < Math.abs(b - x) ? c : b), 0);

/** Detalle de una venta en PDF, con el formato de Contagram (sin costos ni margen: es para compartir con la obra). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  if (!(await getMyPermissions()).has("sales.read")) return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
  const supabase = await createClient();
  const [{ data: sale }, { data: lines }] = await Promise.all([
    supabase.from("sales").select("number,sale_date,voucher_type,customer_id,customer_name_text,currency_code,net_total,total,notes").eq("id", id).is("deleted_at", null).maybeSingle(),
    supabase.from("sale_lines").select("line_no,code_text,description,quantity,unit_price,net_total,total").eq("sale_id", id).order("line_no"),
  ]);
  if (!sale) return NextResponse.json({ error: "Venta no encontrada" }, { status: 404 });
  const r = sale as Row;
  const ls = (lines ?? []) as Row[];
  const cur = r.currency_code === "USD" ? "US" : "";
  const $ = (n: unknown) => `${cur}${peso(n)}`;
  let p: Record<string, string | null> | null = null;
  if (r.customer_id) {
    const { data } = await supabase.from("v_party_list").select("name,legal_name,cuit,vat_condition,category_name,contact_mobile,contact_phone,street,locality,province").eq("party_id", String(r.customer_id)).maybeSingle();
    p = data as Record<string, string | null> | null;
  }

  // El bonificado y el IVA de cada renglón se calculan de los importes guardados (precio x cantidad, neto y total).
  const calc = ls.map((l) => {
    const gross = Number(l.quantity) * Number(l.unit_price), net = Number(l.net_total ?? 0), tot = Number(l.total ?? 0);
    return { l, net, tot, bonif: gross > 0 ? Math.max(0, r2((1 - net / gross) * 100)) : 0, rate: net > 0 ? nearRate((tot / net - 1) * 100) : 0 };
  });
  const COLS: Col[] = [
    { key: "code", head: "Código", w: 55, left: true }, { key: "desc", head: "Descripción", w: 325, left: true }, { key: "qty", head: "Cant.", w: 41, align: "right" },
    { key: "price", head: "Precio Unit.", w: 84, align: "right" }, { key: "bonif", head: "% Bonif.", w: 69, align: "right" }, { key: "sub", head: "Subtotal", w: 82, align: "right" },
    { key: "iva", head: "Alicuota\nIVA", w: 53, align: "right" }, { key: "subiva", head: "Subtotal c/IVA", w: 82, align: "right" }];
  const rows = calc.map(({ l, net, tot, bonif, rate }) => ({ code: splitCode(l.code_text), desc: String(l.description), qty: Number(l.quantity).toLocaleString("es-AR"), price: $(l.unit_price),
    bonif: pctTxt(bonif), sub: $(net), iva: pctTxt(rate), subiva: $(tot) }));

  const byRate = new Map<number, { base: number; vat: number }>();
  for (const c of calc) { const e = byRate.get(c.rate) ?? { base: 0, vat: 0 }; e.base += c.net; e.vat += c.tot - c.net; byRate.set(c.rate, e); }
  const untaxed = byRate.get(0)?.base ?? 0;
  const taxed = [...byRate.entries()].filter(([k]) => k > 0).reduce((a, [, e]) => a + e.base, 0);
  const tot = ls.length
    ? [...(untaxed > 0 ? [{ label: "Importe Neto No Gravado", value: $(r2(untaxed)) }] : []), ...(taxed > 0 ? [{ label: "Importe Neto Gravado", value: $(r2(taxed)) }] : []),
       ...[...byRate.entries()].filter(([k]) => k > 0).sort((a, b) => a[0] - b[0]).map(([k, e]) => ({ label: `IVA ${String(k).replace(".", ",")}%`, value: $(r2(e.base * k / 100)) })),
       { label: "Total Venta", value: $(r.total), bold: true }]
    : [{ label: "Importe Neto", value: $(r.net_total) }, { label: "Total Venta", value: $(r.total), bold: true }];
  const name = p?.name ?? (r.customer_name_text as string | null);
  const dom = `${dash(p?.street)} - ${[p?.locality, p?.province].filter(Boolean).join(" - ") || "-"}`;
  const date = fecha(r.sale_date);

  const pdf = (
    <Document title={`Detalle de venta ${r.number}`} author={COMPANY.name}>
      <DocPage>
        <View style={st.body}>
          <DocHeader gap title={`DETALLE DE VENTA ${String(r.number)}`} lines={<Emision value={date} />} vtoLabel="Fecha de Vto. para el pago:" vtoValue={date} />
          <PartyBox
            left={<><Field label="Razón Social:" w={60} value={dash(name)} /><Field label="Nombre:" w={60} value="-" /><Field label="Apellido:" w={60} value="-" /><Field label="Teléfono:" w={60} value={dash(p?.contact_mobile ?? p?.contact_phone)} /><Field label="Domicilio:" w={60} value={dom} /></>}
            right={<><Field label="CUIT:" value={dash(cuitFmt(p?.cuit))} /><Field label="Condición IVA:" value={dash(p?.vat_condition)} /><Field label="Categoría:" w={70} value={dash(p?.category_name)} /><Field label="Vendedor:" w={70} value="-" /></>} />
          <Grid cols={COLS} rows={rows} />
          {ls.length === 0 && <View style={{ marginTop: 10 }}><TextBox label="Aviso" text="Esta venta no tiene renglones cargados." /></View>}
        </View>
        <TotalsBox rows={tot} />
        {r.notes ? <TextBox label="Observaciones" text={String(r.notes)} /> : null}
        <PageFoot />
      </DocPage>
    </Document>
  );
  const buf = await renderToBuffer(pdf);
  return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="Venta-${r.number}.pdf"` } });
}
