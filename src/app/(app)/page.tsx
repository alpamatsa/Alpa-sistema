import Link from "next/link";
import { createClient } from "@/shared/lib/supabase/server";
import { InsuranceAlerts } from "./insurance-alerts";
import { getMyPermissions } from "@/shared/lib/permissions";
import { CountUp } from "@/shared/ui/count-up";
import { Donut, GroupedBars, HBars, Legend, LineChart, SERIES_COLORS, compact, money } from "@/shared/ui/charts";

type Monthly = { kind: string; period: string; n: number; net: number; total: number };
type Top = { kind: string; name: string; n: number; total: number };
type Quote = { status: string; n: number; total: number };
const QUOTE_STATUS: Record<string, string> = { pending: "Pendiente", accepted: "Aceptado", converted: "Convertido en venta", rejected: "Rechazado", expired: "Vencido", unknown: "Sin estado" };
const isoDate = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);
const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const num = (v: unknown) => Number(v ?? 0);

function Kpi({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="glass kpi rounded-2xl px-4 py-3.5">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums" style={tone ? { color: tone } : undefined}><CountUp value={value} /></div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  );
}
function Panel({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="glass space-y-4 rounded-2xl p-5">
      <div><h2 className="text-base font-semibold">{title}</h2>{note && <p className="text-xs text-muted">{note}</p>}</div>
      {children}
    </section>
  );
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ anio?: string; desde?: string; hasta?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [{ data: profile }, permissions] = await Promise.all([
    supabase.from("profiles").select("full_name,email").eq("id", user!.id).maybeSingle(),
    getMyPermissions(),
  ]);
  const name = profile?.full_name || profile?.email || "";
  const header = (sub: string) => (
    <header>
      <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Hola{name ? `, ${name}` : ""}</h1>
      <p className="mt-1 text-muted">{sub}</p>
    </header>
  );

  const canSales = permissions.has("sales.read"), canBuy = permissions.has("purchases.read"), canExp = permissions.has("expenses.read");
  const canCost = permissions.has("sales.read_costs"), canQuotes = permissions.has("quotes.read");
  if (!canSales && !canBuy && !canExp) {
    return (
      <div className="max-w-3xl space-y-8">
        {header(permissions.size === 0 ? "Todavía no tenés un rol asignado." : "Elegí un módulo del menú para empezar.")}
        {permissions.size === 0 && (
          <section className="glass rounded-2xl p-6">
            <h2 className="font-medium">Sin permisos asignados</h2>
            <p className="mt-1 text-sm text-muted">Pedile a Administración general que te asigne un rol para ver el contenido.</p>
          </section>
        )}
      </div>
    );
  }

  // Años con datos (una sola consulta liviana) y rango elegido: fechas > "todos" > año
  const { data: yrs } = await supabase.rpc("dash_monthly", { p_from: null, p_to: null, p_bucket: "year" });
  const years = [...new Set(((yrs ?? []) as Monthly[]).map((x) => Number(x.period.slice(0, 4))))].sort((a, b) => b - a);
  const nowYear = new Date().getFullYear();
  const desde = isoDate(sp.desde), hasta = isoDate(sp.hasta);
  const all = sp.anio === "todos";
  const wanted = Number(sp.anio);
  const year = years.includes(wanted) ? wanted : years.includes(nowYear) ? nowYear : years[0] ?? nowYear;
  const custom = Boolean(desde || hasta);
  const from = custom ? desde : all ? null : `${year}-01-01`;
  const to = custom ? hasta : all ? null : `${year}-12-31`;
  const spanYears = (Date.parse(to ?? `${nowYear}-12-31`) - Date.parse(from ?? `${years[years.length - 1] ?? nowYear}-01-01`)) / 31_557_600_000;
  const spanDays = custom && from && to ? (Date.parse(to) - Date.parse(from)) / 86_400_000 : Infinity;
  const bucket = spanYears > 2 ? "year" : spanDays <= 62 ? "day" : "month";
  const periodText = custom ? `${desde ? desde.split("-").reverse().join("/") : "el inicio"} al ${hasta ? hasta.split("-").reverse().join("/") : "hoy"}` : all ? "todos los años" : String(year);

  const [{ data: m }, { data: t }, { data: r }, { data: qd }] = await Promise.all([
    supabase.rpc("dash_monthly", { p_from: from, p_to: to, p_bucket: bucket }),
    supabase.rpc("dash_top", { p_from: from, p_to: to }),
    canCost ? supabase.rpc("dash_sales_result", { p_from: from, p_to: to, p_bucket: bucket }) : Promise.resolve({ data: [] }),
    canQuotes ? supabase.rpc("dash_quotes", { p_from: from, p_to: to }) : Promise.resolve({ data: [] }),
  ]);
  const canLogi = permissions.has("logistics.read");
  let tq = supabase.from("v_shipment_trips").select("result").eq("status", "COMPLETADO").limit(5000);
  if (from) tq = tq.gte("trip_date", from);
  if (to) tq = tq.lte("trip_date", to);
  const { data: trips } = canLogi ? await tq : { data: [] };
  const nTrips = (trips ?? []).length, tripsResult = (trips ?? []).reduce((p, x) => p + num((x as { result: number | null }).result), 0);
  const monthly = (m ?? []) as Monthly[], tops = (t ?? []) as Top[], quotes = (qd ?? []) as Quote[];
  const resRows = (r ?? []) as { period: string; net: number; result: number }[];

  // Eje de períodos: meses (o años) desde el primer dato hasta el último
  const keys = [...new Set([...monthly.map((x) => x.period), ...resRows.map((x) => x.period)])].sort();
  const periods: string[] = [];
  if (keys.length) {
    const [y0, m0] = keys[0].split("-").map(Number), [y1, m1] = keys[keys.length - 1].split("-").map(Number);
    if (bucket === "day") {
      for (let t = Date.parse(keys[0]); t <= Date.parse(keys[keys.length - 1]); t += 86_400_000) periods.push(new Date(t).toISOString().slice(0, 10));
    } else if (bucket === "year") for (let y = y0; y <= y1; y++) periods.push(`${y}-01-01`);
    else for (let i = y0 * 12 + m0 - 1; i <= y1 * 12 + m1 - 1; i++) periods.push(`${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}-01`);
  }
  const multiYear = new Set(periods.map((p) => p.slice(0, 4))).size > 1;
  const labels = periods.map((p) => bucket === "day" ? `${Number(p.slice(8, 10))}/${Number(p.slice(5, 7))}` : bucket === "year" ? p.slice(0, 4) : multiYear ? `${MONTHS[Number(p.slice(5, 7)) - 1]} ${p.slice(2, 4)}` : MONTHS[Number(p.slice(5, 7)) - 1]);
  const series = (kind: string, field: "net" | "total" | "n") => periods.map((p) => monthly.filter((x) => x.kind === kind && x.period === p).reduce((a, x) => a + num(x[field]), 0));
  const sum = (a: number[]) => a.reduce((p, c) => p + c, 0);
  const cumul = (a: number[]) => { let s = 0; return a.map((v) => (s += v)); };
  const sales = series("sales", "net"), buys = series("purchases", "net"), exps = series("expenses", "total");
  const salesTotal = sum(series("sales", "total"));
  const topOf = (kind: string, n = 8) => tops.filter((x) => x.kind === kind).map((x) => ({ name: x.name, value: num(x.total) })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value).slice(0, n);
  const resVals = periods.map((p) => resRows.filter((x) => x.period === p).reduce((a, x) => a + num(x.result), 0));
  const resTotal = sum(resVals), resNet = resRows.reduce((p, x) => p + num(x.net), 0);
  const nSales = monthly.filter((x) => x.kind === "sales").reduce((p, x) => p + Number(x.n), 0);
  const nBuys = monthly.filter((x) => x.kind === "purchases").reduce((p, x) => p + Number(x.n), 0);
  const nExps = monthly.filter((x) => x.kind === "expenses").reduce((p, x) => p + Number(x.n), 0);
  const salesCount = series("sales", "n");
  const salesAvg = sales.map((v, i) => (salesCount[i] ? v / salesCount[i] : 0));
  const countFmt = (n: number) => n.toLocaleString("es-AR");
  const pend = quotes.find((x) => x.status === "pending");

  const lines: { key: string; label: string; color: string; values: number[]; on: boolean }[] = [
    { key: "sales", label: "Ventas (neto)", color: SERIES_COLORS.sales, values: sales, on: canSales },
    { key: "purchases", label: "Compras (neto)", color: SERIES_COLORS.purchases, values: buys, on: canBuy },
    { key: "expenses", label: "Gastos", color: SERIES_COLORS.expenses, values: exps, on: canExp },
  ];
  const active = lines.filter((l) => l.on);
  const empty = periods.length === 0;

  return (
    <div className="space-y-6">
      {header(`Resumen de ${periodText}. Los totales incluyen solo lo que tu usuario puede ver.`)}

      <InsuranceAlerts />

      <form method="get" className="glass flex flex-wrap items-end gap-3 rounded-2xl p-4">
        <label className="space-y-1 text-xs font-medium text-muted">Año
          <select name="anio" defaultValue={all ? "todos" : String(year)} className="field block w-32 text-sm font-normal text-fg">
            <option value="todos">Todos los años</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-xs font-medium text-muted">Desde
          <input type="date" name="desde" defaultValue={desde ?? ""} className="field block text-sm font-normal text-fg" />
        </label>
        <label className="space-y-1 text-xs font-medium text-muted">Hasta
          <input type="date" name="hasta" defaultValue={hasta ?? ""} className="field block text-sm font-normal text-fg" />
        </label>
        <button type="submit" className="btn-primary">Aplicar</button>
        {(custom || all || sp.anio) && <Link href="/" className="btn-ghost">Limpiar</Link>}
        <p className="basis-full text-xs text-muted">Si elegís fechas, se usan en lugar del año. Con más de dos años de rango, el gráfico agrupa por año; con dos meses o menos, por día.</p>
      </form>

      <div key={`k-${periodText}`} className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-6">
        {canSales && <Kpi label="Ventas" value={countFmt(nSales)} hint={`${money(sum(sales))} netos`} tone={SERIES_COLORS.sales} />}
        {canSales && <Kpi label="Venta promedio" value={nSales ? money(sum(sales) / nSales) : "—"} hint="Neto por venta" />}
        {canBuy && <Kpi label="Compras" value={countFmt(nBuys)} hint={`${money(sum(buys))} netos`} />}
        {canExp && <Kpi label="Gastos" value={countFmt(nExps)} hint={money(sum(exps))} />}
        {canLogi && <Kpi label="Envíos" value={countFmt(nTrips)} hint={`Viajes completados · resultado ${money(tripsResult)}`} />}
        {canCost && resNet > 0 && <Kpi label="Margen bruto" value={`${((resTotal / resNet) * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })} %`} hint={`Resultado ${money(resTotal)}`} tone={SERIES_COLORS.result} />}
      </div>

      {empty ? <p className="text-sm text-muted">No hay movimientos en este período.</p> : (
        <div key={`p-${periodText}-${bucket}`} className="stagger grid gap-6 lg:grid-cols-2">
          <Panel title={bucket === "year" ? "Año a año" : bucket === "day" ? "Día a día" : "Mes a mes"} note="Sin IVA. Compras y gastos van apilados para compararlos con las ventas.">
            <Legend items={active.map((l) => ({ label: l.label, color: l.color }))} />
            <GroupedBars labels={labels} width={480} series={active.map((l) => ({ label: l.label, color: l.color, values: l.values, group: l.key === "sales" ? undefined : "costos" }))} caption={`Ventas, compras y gastos por período (${periodText})`} />
          </Panel>
          {canSales && <Panel title="Total y promedio de ventas" note="Venta neta total y promedio por venta de cada período, sin IVA.">
            <Legend items={[{ label: "Total ventas", color: "#14A38B" }, { label: "Venta promedio", color: SERIES_COLORS.sales }]} />
            <LineChart labels={labels} width={480} area series={[{ label: "Total ventas", color: "#14A38B", values: sales }, { label: "Venta promedio", color: SERIES_COLORS.sales, values: salesAvg }]} caption={`Total y promedio de ventas (${periodText})`} />
          </Panel>}
          {canSales && <Panel title="Cantidad de ventas" note="Ventas emitidas en cada período.">
            <GroupedBars labels={labels} width={480} showValues format={countFmt} series={[{ label: "Ventas", color: SERIES_COLORS.sales, values: salesCount }]} caption={`Cantidad de ventas por período (${periodText})`} />
          </Panel>}
          <Panel title="Tendencia acumulada" note="Cuánto se fue sumando en el período, sin IVA. Una línea que sube más rápido es un rubro que crece.">
            <Legend items={active.map((l) => ({ label: l.label, color: l.color }))} />
            <LineChart labels={labels} width={480} series={active.map((l) => ({ label: l.label, color: l.color, values: cumul(l.values) }))} caption={`Totales acumulados (${periodText})`} />
          </Panel>
          {canCost && resNet > 0 && (
            <Panel title="Resultado de ventas" note="Venta neta menos costo de mercadería vendida, según el informe detallado de Contagram.">
              <GroupedBars labels={labels} width={480} series={[{ label: "Resultado", color: SERIES_COLORS.result, values: resVals }]} caption={`Resultado de ventas (${periodText})`} />
            </Panel>
          )}
          {canSales && <Panel title="Mayores clientes" note="Ventas con IVA"><HBars rows={topOf("customer")} color={SERIES_COLORS.sales} caption="Mayores clientes" /></Panel>}
          {canBuy && <Panel title="Compras por proveedor" note="Participación sobre el total comprado (con IVA)"><Donut rows={topOf("supplier", 40)} hole={0} caption="Compras por proveedor" /></Panel>}
          {canQuotes && quotes.length > 0 && <Panel title="Presupuestos por estado" note="Cantidad de presupuestos emitidos en el período"><Donut rows={quotes.map((q) => ({ name: QUOTE_STATUS[q.status] ?? q.status, value: Number(q.n) }))} centerLabel={String(quotes.reduce((p, q) => p + Number(q.n), 0))} caption="Presupuestos por estado" format={(n) => `${n.toLocaleString("es-AR")} presupuestos`} /></Panel>}
          {canExp && <Panel title="Gastos por categoría" note="Participación sobre el total de gastos"><Donut rows={topOf("expense_category", 40)} centerLabel={compact(sum(exps))} caption="Gastos por categoría" /></Panel>}
        </div>
      )}
      <p className="text-xs text-muted">Escala del gráfico en millones ({compact(1_000_000)} = un millón).</p>
    </div>
  );
}
