import Link from "next/link";
import { createClient } from "@/shared/lib/supabase/server";
import { getMyPermissions } from "@/shared/lib/permissions";
import { GroupedBars, HBars, Legend, SERIES_COLORS, compact, money } from "@/shared/ui/charts";

type Monthly = { kind: string; month: string; n: number; net: number; total: number };
type Top = { kind: string; year: number; name: string; n: number; total: number };
const MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const num = (v: unknown) => Number(v ?? 0);

function Kpi({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="px-4 py-3.5">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums" style={tone ? { color: tone } : undefined}>{value}</div>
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

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ anio?: string }> }) {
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

  const [{ data: m }, { data: t }, { data: r }, quotes] = await Promise.all([
    supabase.from("v_dash_monthly").select("*"),
    supabase.from("v_dash_top").select("*"),
    canCost ? supabase.from("v_dash_sales_result").select("*") : Promise.resolve({ data: [] as { month: string; net: number; cmv: number; result: number }[] }),
    canQuotes ? supabase.from("v_quote_list").select("total", { count: "exact" }).eq("status", "pending").limit(1000) : Promise.resolve({ data: null, count: null }),
  ]);
  const monthly = (m ?? []) as Monthly[], tops = (t ?? []) as Top[];
  const years = [...new Set(monthly.map((x) => Number(x.month.slice(0, 4))))].sort((a, b) => b - a);
  const nowYear = new Date().getFullYear();
  const wanted = Number(sp.anio);
  const year = years.includes(wanted) ? wanted : years.includes(nowYear) ? nowYear : years[0] ?? nowYear;

  const series = (kind: string, field: "net" | "total") => {
    const v = Array(12).fill(0) as number[];
    for (const x of monthly) if (x.kind === kind && Number(x.month.slice(0, 4)) === year) v[Number(x.month.slice(5, 7)) - 1] += num(x[field]);
    return v;
  };
  const sales = series("sales", "net"), buys = series("purchases", "net"), exps = series("expenses", "total");
  const sum = (a: number[]) => a.reduce((p, c) => p + c, 0);
  const salesTotal = sum(series("sales", "total"));
  const topOf = (kind: string) => tops.filter((x) => x.kind === kind && x.year === year).map((x) => ({ name: x.name, value: num(x.total) })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value).slice(0, 8);
  const res = ((r ?? []) as { month: string; net: number; cmv: number; result: number }[]).filter((x) => Number(x.month.slice(0, 4)) === year);
  const resVals = Array(12).fill(0) as number[];
  for (const x of res) resVals[Number(x.month.slice(5, 7)) - 1] += num(x.result);
  const resTotal = sum(resVals), resNet = res.reduce((p, x) => p + num(x.net), 0);
  const nSales = monthly.filter((x) => x.kind === "sales" && Number(x.month.slice(0, 4)) === year).reduce((p, x) => p + Number(x.n), 0);
  const pend = (quotes.data ?? []) as { total: number }[];

  const lines: { key: string; label: string; color: string; values: number[]; on: boolean }[] = [
    { key: "sales", label: "Ventas (neto)", color: SERIES_COLORS.sales, values: sales, on: canSales },
    { key: "purchases", label: "Compras (neto)", color: SERIES_COLORS.purchases, values: buys, on: canBuy },
    { key: "expenses", label: "Gastos", color: SERIES_COLORS.expenses, values: exps, on: canExp },
  ];
  const active = lines.filter((l) => l.on);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {header(`Resumen de ${year}. Los totales incluyen solo lo que tu usuario puede ver.`)}
        <nav aria-label="Año" className="flex flex-wrap gap-1.5">
          {years.map((y) => (
            <Link key={y} href={`/?anio=${y}`} aria-current={y === year ? "page" : undefined}
              className={y === year ? "btn-primary !px-3 !py-1.5 text-sm" : "btn-ghost !px-3 !py-1.5 text-sm"}>{y}</Link>
          ))}
        </nav>
      </div>

      <div className="glass grid grid-cols-2 divide-line rounded-2xl lg:grid-cols-4 lg:divide-x">
        {canSales && <Kpi label="Ventas netas" value={money(sum(sales))} hint={`${money(salesTotal)} con IVA · ${nSales.toLocaleString("es-AR")} ventas`} tone={SERIES_COLORS.sales} />}
        {canBuy && <Kpi label="Compras netas" value={money(sum(buys))} />}
        {canExp && <Kpi label="Gastos" value={money(sum(exps))} />}
        {canCost && resNet > 0 && <Kpi label="Margen bruto" value={`${((resTotal / resNet) * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })} %`} hint={`Resultado ${money(resTotal)}`} tone={SERIES_COLORS.result} />}
        {canQuotes && !canCost && <Kpi label="Presupuestos pendientes" value={String(quotes.count ?? pend.length)} hint={money(pend.reduce((p, x) => p + num(x.total), 0))} />}
      </div>

      <Panel title="Mes a mes" note="Importes en pesos, sin IVA. Las compras incluyen los comprobantes que tu usuario puede ver.">
        <Legend items={active.map((l) => ({ label: l.label, color: l.color }))} />
        <GroupedBars labels={MONTHS} series={active.map((l) => ({ label: l.label, color: l.color, values: l.values }))} caption={`Ventas, compras y gastos por mes de ${year}`} />
      </Panel>

      {canCost && resNet > 0 && (
        <Panel title="Resultado de ventas por mes" note="Venta neta menos costo de mercadería vendida, según el informe detallado de Contagram.">
          <GroupedBars labels={MONTHS} series={[{ label: "Resultado", color: SERIES_COLORS.result, values: resVals }]} caption={`Resultado de ventas por mes de ${year}`} />
        </Panel>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {canSales && <Panel title="Mayores clientes" note="Ventas con IVA"><HBars rows={topOf("customer")} color={SERIES_COLORS.sales} caption="Mayores clientes" /></Panel>}
        {canBuy && <Panel title="Mayores proveedores" note="Compras con IVA"><HBars rows={topOf("supplier")} color={SERIES_COLORS.purchases} caption="Mayores proveedores" /></Panel>}
        {canExp && <Panel title="Gastos por categoría"><HBars rows={topOf("expense_category")} color={SERIES_COLORS.expenses} caption="Gastos por categoría" /></Panel>}
      </div>
      <p className="text-xs text-muted">Escala del gráfico en millones ({compact(1_000_000)} = un millón). Las ventas cargadas empiezan en enero de 2026; los años anteriores muestran solo compras y gastos.</p>
    </div>
  );
}
