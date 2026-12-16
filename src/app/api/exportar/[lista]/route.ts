import ExcelJS from "exceljs";
import { LISTS, type ExportCol } from "@/modules/export/lists";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;
const MAX_ROWS = 50_000;
const isDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

function cell(c: ExportCol, v: unknown): ExcelJS.CellValue {
  if (v === null || v === undefined || v === "") return null;
  switch (c.type) {
    case "money": case "num": { const n = Number(v); return Number.isFinite(n) ? n : null; }
    case "bool": return v ? "Sí" : "No";
    case "list": return Array.isArray(v) ? v.join(", ") : String(v);
    case "date": { const t = String(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(t) ? new Date(`${t}T12:00:00Z`) : null; }
    default: return c.map ? c.map[String(v)] ?? String(v) : String(v);
  }
}

export async function GET(req: Request, ctx: { params: Promise<{ lista: string }> }) {
  const { lista } = await ctx.params;
  const def = LISTS[lista];
  if (!def) return new Response("Lista no encontrada.", { status: 404 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Iniciá sesión para exportar.", { status: 401 });
  if (!(await getMyPermissions()).has(def.perm)) return new Response("No tenés permiso para exportar esta lista.", { status: 403 });

  const url = new URL(req.url);
  const sp = Object.fromEntries(url.searchParams.entries());
  const xd = url.searchParams.get("xd"), xh = url.searchParams.get("xh");
  const rows: Record<string, unknown>[] = [];
  for (let i = 0; i * 1000 < MAX_ROWS; i++) {
    let q = supabase.from(def.view).select("*");
    q = def.filter(q, sp);
    if (isDate(xd)) q = q.gte(def.dateCol, xd);
    if (isDate(xh)) q = q.lte(def.dateCol, xh);
    for (const [col, asc] of def.order) q = q.order(col, { ascending: asc });
    const { data, error } = await q.range(i * 1000, i * 1000 + 999);
    if (error) return new Response("No se pudo armar el Excel.", { status: 500 });
    rows.push(...((data ?? []) as Record<string, unknown>[]));
    if ((data ?? []).length < 1000) break;
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = "ALPA";
  const ws = wb.addWorksheet(def.title);
  ws.columns = def.cols.map((c) => ({
    header: c.header, key: c.key, width: Math.min(40, Math.max(12, c.header.length + 4)),
    style: c.type === "money" ? { numFmt: "#,##0.00" } : c.type === "date" ? { numFmt: "dd/mm/yyyy" } : undefined,
  }));
  for (const r of rows) ws.addRow(Object.fromEntries(def.cols.map((c) => [c.key, cell(c, r[c.key])])));
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF00638E" } };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: def.cols.length } };

  const info = wb.addWorksheet("Datos de la exportación");
  const applied = [...url.searchParams.entries()].filter(([k, v]) => v && k !== "page");
  info.addRows([["Lista", def.title], ["Generado", new Date().toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })], ["Usuario", user.email ?? ""], ["Filas", rows.length],
    ["Rango", isDate(xd) || isDate(xh) ? `${def.dateLabel}: ${isDate(xd) ? xd : "inicio"} a ${isDate(xh) ? xh : "hoy"}` : "Sin rango de fechas"], [], ["Filtros aplicados"],
    ...(applied.length ? applied.map(([k, v]) => [k, v]) : [["(ninguno)"]]), [], ["Solo incluye lo que tu usuario tiene permiso de ver. Los importes están en pesos salvo que la moneda indique otra."]]);
  info.getColumn(1).width = 26; info.getColumn(2).width = 60;

  const buf = await wb.xlsx.writeBuffer();
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="alpa-${lista}-${stamp}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
