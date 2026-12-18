import { Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { COMPANY } from "@/shared/config/company";
import { LOGO_DATA_URI } from "./logo-data";

/** Formato de los comprobantes de ALPA (idéntico al de Contagram): encabezado con logo y "X", datos del cliente, tabla con bordes, totales en caja gris. */
const B = "0.75pt solid #000";
const GRAY = "#b9b9b9";
export const st = StyleSheet.create({
  page: { paddingTop: 16, paddingHorizontal: 14, paddingBottom: 50, fontSize: 8.5, fontFamily: "Helvetica", color: "#000" },
  body: { flexGrow: 1 },
  head: { flexDirection: "row", border: B, height: 148 },
  headL: { width: "50%", borderRight: B, paddingLeft: 10 },
  headR: { width: "50%", paddingLeft: 40 },
  xBox: { position: "absolute", top: 0, left: "46%", width: 45, height: 36, border: B, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  xT: { fontSize: 30, fontFamily: "Helvetica-Bold", marginTop: -2 },
  title: { fontSize: 17.5, fontFamily: "Helvetica-Bold", marginTop: 14 },
  co: { fontFamily: "Helvetica-Bold", fontSize: 9.5 },
  vto: { borderLeft: B, borderRight: B, borderBottom: B, height: 22, paddingLeft: "50%", justifyContent: "center", flexDirection: "row", alignItems: "center" },
  party: { border: B, marginTop: 2, paddingHorizontal: 10, paddingVertical: 5, flexDirection: "row" },
  pRow: { flexDirection: "row", height: 10 },
  b: { fontFamily: "Helvetica-Bold" },
  tbl: { marginTop: 2, borderLeft: "0.5pt solid #000", borderTop: "0.5pt solid #000" },
  tr: { flexDirection: "row", minHeight: 22 },
  th: { flexDirection: "row", backgroundColor: GRAY, minHeight: 16.5 },
  cell: { borderRight: "0.5pt solid #000", borderBottom: "0.5pt solid #000", paddingHorizontal: 3.5, paddingTop: 2, fontSize: 7.5 },
  cellH: { fontFamily: "Helvetica-Bold", fontSize: 7.5, textAlign: "center", justifyContent: "center", paddingTop: 4.5 },
  right: { textAlign: "right" },
  tot: { alignSelf: "flex-end", width: 220, backgroundColor: GRAY, border: B, paddingHorizontal: 12, paddingVertical: 11, marginTop: 8 },
  totRow: { flexDirection: "row", justifyContent: "space-between", height: 15.5, alignItems: "center", fontSize: 8.5 },
  totB: { fontFamily: "Helvetica-Bold", fontSize: 9.5 },
  box: { border: B, paddingHorizontal: 6, paddingTop: 4, paddingBottom: 8, marginTop: 2, fontSize: 8.5, lineHeight: 1.25 },
  foot: { position: "absolute", bottom: 20, left: 14, right: 14, borderTop: "0.5pt solid #bbb", paddingTop: 12, flexDirection: "row", justifyContent: "flex-end", fontSize: 7.5 },
});

export const peso = (n: unknown) => `$${Number(n ?? 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const fecha = (v: unknown) => (typeof v === "string" && v ? v.slice(0, 10).split("-").reverse().join("/") : "");
export const cuitFmt = (c: unknown) => { const x = String(c ?? "").replace(/\D/g, ""); return x.length === 11 ? `${x.slice(0, 2)}-${x.slice(2, 10)}-${x.slice(10)}` : String(c ?? ""); };
const dash = (v: unknown) => (v === null || v === undefined || v === "" ? "-" : String(v));
const pctTxt = (n: number) => `${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })}%`;
export { dash, pctTxt };

/** Encabezado: logo + datos de ALPA (izquierda), "X" en el centro, título y fechas (derecha). `gap`: separa el domicilio del teléfono (como en el detalle de venta). */
export function DocHeader({ title, lines, vtoLabel, vtoValue, gap }: { title: string; lines: ReactNode; vtoLabel?: string; vtoValue?: string; gap?: boolean }) {
  return (
    <View>
      <View style={st.head}>
        <View style={st.headL}>
          <Image src={LOGO_DATA_URI} style={{ width: 86, height: 75, marginTop: 5, marginLeft: 30 }} />
          <Text style={[st.co, { marginTop: 2 }]}>{COMPANY.name}</Text>
          <Text style={{ marginTop: gap ? 9 : 10 }}>{COMPANY.address}</Text>
          <Text style={{ marginTop: gap ? 9 : 2 }}>Tel: {COMPANY.phone}</Text>
          <Text>{COMPANY.email}</Text>
        </View>
        <View style={st.headR}><Text style={st.title}>{title}</Text>{lines}</View>
        <View style={st.xBox}><Text style={st.xT}>X</Text></View>
      </View>
      <View style={st.vto}>{vtoLabel ? <Text><Text style={[st.b, { fontSize: 9.5 }]}>{vtoLabel} </Text><Text style={{ fontSize: 9.5 }}> {vtoValue}</Text></Text> : null}</View>
    </View>
  );
}

/** "Fecha de Emisión: 14/12/2026" con el valor en negrita, como en Contagram. */
export const Emision = ({ value, top = 40 }: { value: string; top?: number }) => (
  <Text style={{ marginTop: top }}><Text style={[st.b, { fontSize: 8.5 }]}>Fecha de Emisión: </Text><Text style={[st.b, { fontSize: 9.5 }]}>{value}</Text></Text>
);

export function Field({ label, value, w, bold }: { label: string; value: string; w?: number; bold?: boolean }) {
  return <View style={st.pRow}><Text style={[st.b, w ? { width: w } : {}]}>{label}{w ? "" : " "}</Text><Text style={bold ? st.b : undefined}>{value}</Text></View>;
}
export const PartyBox = ({ left, right }: { left: ReactNode; right: ReactNode }) => (
  <View style={st.party}><View style={{ width: "58%" }}>{left}</View><View style={{ width: "42%" }}>{right}</View></View>
);

export type Col = { head: string; w: number; align?: "right"; key: string; left?: boolean };
/** Código de producto partido en el guion ("2024-" / "1101"), tal cual sale en Contagram. */
export const splitCode = (c: unknown) => (c ? String(c).replace(/^(\d{4}-)(.+)$/, "$1\n$2") : "-");

/** Tabla con bordes de celda. `w` son proporciones. */
export function Grid({ cols, rows }: { cols: Col[]; rows: Record<string, string>[] }) {
  const sum = cols.reduce((a, c) => a + c.w, 0);
  const wd = (c: Col) => `${(c.w / sum) * 100}%`;
  return (
    <View style={st.tbl}>
      <View style={st.th} fixed>
        {cols.map((c) => <Text key={c.key} style={[st.cell, st.cellH, { width: wd(c) }, c.left ? { textAlign: "left" } : {}]}>{c.head}</Text>)}
      </View>
      {rows.map((r, i) => (
        <View key={i} style={st.tr} wrap={false}>
          {cols.map((c) => <Text key={c.key} style={[st.cell, { width: wd(c) }, c.align === "right" ? { textAlign: "right", paddingHorizontal: 2.5 } : {}]}>{r[c.key]}</Text>)}
        </View>
      ))}
    </View>
  );
}

export const TotalsBox = ({ rows, width }: { rows: { label: string; value: string; bold?: boolean }[]; width?: number }) => (
  <View style={[st.tot, width ? { width } : {}]} wrap={false}>
    {rows.map((r) => <View key={r.label} style={st.totRow}><Text style={r.bold ? st.totB : undefined}>{r.label}</Text><Text style={r.bold ? st.totB : undefined}>{r.value}</Text></View>)}
  </View>
);
export const TextBox = ({ label, text }: { label: string; text: string }) => (
  <View style={st.box} wrap={false}><Text><Text style={st.b}>{label}: </Text>{text}</Text></View>
);
export const PageFoot = () => <View style={st.foot} fixed><Text render={({ pageNumber, totalPages }) => `Pág ${pageNumber}/${totalPages}`} /></View>;
export const DocPage = ({ children }: { children: ReactNode }) => <Page size="A4" style={st.page}>{children}</Page>;
