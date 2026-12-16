import Link from "next/link";
import { notFound } from "next/navigation";
import { GroupedBars, HBars, Legend, money } from "@/shared/ui/charts";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader, TableShell, cleanQuery, td, th } from "@/shared/ui/list-kit";

type T = { trip_date: string | null; status: string; carrier_name: string | null; total_weight_kg: number | null; est_cost: number | null; final_cost: number | null; cost_used: number | null; charged_total: number | null; result: number | null };
const ars = (n: number) => `${n < 0 ? "−" : ""}$ ${Math.abs(n).toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;
const ym = (d: string) => d.slice(0, 7);
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const perms = await getMyPermissions();
  if (!perms.has("logistics.read")) notFound();
  const p = ["mes", "30", "90", "todo"].includes(cleanQuery(sp.p)) ? cleanQuery(sp.p) : "90";
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  const since = p === "mes" ? today.slice(0, 8) + "01" : p === "todo" ? "" : new Date(Date.parse(today) - Number(p) * 864e5).toISOString().slice(0, 10);
  const supabase = await createClient();
  let q = supabase.from("v_shipment_trips").select("trip_date,status,carrier_name,total_weight_kg,est_cost,final_cost,cost_used,charged_total,result").neq("status", "CANCELADO").limit(2000);
  if (since) q = q.gte("trip_date", since);
  const { data, error } = await q;
  const trips = ((data ?? []) as T[]).map((t) => ({ ...t, est_cost: t.est_cost === null ? null : Number(t.est_cost), final_cost: t.final_cost === null ? null : Number(t.final_cost), cost_used: t.cost_used === null ? null : Number(t.cost_used), charged_total: t.charged_total === null ? null : Number(t.charged_total), result: t.result === null ? null : Number(t.result), total_weight_kg: t.total_weight_kg === null ? null : Number(t.total_weight_kg) }));
  const withResult = trips.filter((t) => t.result !== null);
  const charged = withResult.reduce((a, t) => a + (t.charged_total ?? 0), 0);
  const cost = withResult.reduce((a, t) => a + (t.cost_used ?? 0), 0);
  const result = charged - cost;
  const cmp = trips.filter((t) => t.final_cost !== null && t.est_cost !== null);
  const est = cmp.reduce((a, t) => a + (t.est_cost ?? 0), 0), real = cmp.reduce((a, t) => a + (t.final_cost ?? 0), 0);
  const kg = trips.reduce((a, t) => a + (t.total_weight_kg ?? 0), 0);
  const costAll = trips.reduce((a, t) => a + (t.cost_used ?? 0), 0);

  const byMonth = new Map<string, { charged: number; cost: number }>();
  for (const t of withResult) { if (!t.trip_date) continue; const k = ym(t.trip_date); const m = byMonth.get(k) ?? { charged: 0, cost: 0 }; m.charged += t.charged_total ?? 0; m.cost += t.cost_used ?? 0; byMonth.set(k, m); }
  const months = [...byMonth.keys()].sort();
  const byCarrier = new Map<string, { n: number; cost: number; result: number }>();
  for (const t of trips) { const k = t.carrier_name ?? "Sin fletero"; const c = byCarrier.get(k) ?? { n: 0, cost: 0, result: 0 }; c.n++; c.cost += t.cost_used ?? 0; c.result += t.result ?? 0; byCarrier.set(k, c); }
  const carriers = [...byCarrier.entries()].sort((a, b) => b[1].n - a[1].n);

  const kpi = (label: string, value: string, tone?: "pos" | "neg", sub?: string) => (
    <div className="glass rounded-2xl p-4"><div className="text-xs text-muted">{label}</div>
      <div className={`mt-1 text-xl font-semibold ${tone === "neg" ? "text-danger" : tone === "pos" ? "text-emerald-600 dark:text-emerald-400" : ""}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}</div>);
  const tab = (v: string, l: string) => <Link key={v} href={`?p=${v}`} className={`chip text-sm ${p === v ? "font-semibold text-brand-fg" : "text-muted"}`}>{l}</Link>;
  return (
    <div className="space-y-5">
      <header><Link href="/logistica" className="text-sm text-muted hover:underline">Logística</Link></header>
      <ListHeader title="Dashboard de envíos" total={null}
        subtitle="Resultado de los viajes: lo cobrado al cliente (sin IVA) menos lo que salió cada viaje. Solo cuentan los viajes con todos los envíos cobrados cargados; los demás figuran en el costo y la cantidad de viajes." />
      <div className="flex flex-wrap gap-2">{tab("mes", "Este mes")}{tab("30", "30 días")}{tab("90", "90 días")}{tab("todo", "Todo")}</div>
      {error ? <ErrorBox message={error.message} /> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {kpi("Viajes", String(trips.length), undefined, `${kg.toLocaleString("es-AR", { maximumFractionDigits: 0 })} kg movidos`)}
            {kpi("Costo de envíos", ars(costAll), undefined, "Final si está, si no estimado")}
            {kpi("Cobrado al cliente", ars(charged), undefined, `${withResult.length} viajes con cobro cargado`)}
            {kpi(result >= 0 ? "Ganamos en envíos" : "Perdimos en envíos", ars(result), result >= 0 ? "pos" : "neg", "Cobrado menos costo, viajes con cobro cargado")}
          </div>
          {cmp.length > 0 && <p className="text-sm text-muted">Estimado vs. real ({cmp.length} viajes con costo final): estimado {ars(est)}, real {ars(real)}, diferencia {ars(real - est)}.</p>}
          {months.length > 0 && (
            <section className="glass space-y-2 rounded-2xl p-4">
              <Legend items={[{ label: "Cobrado", color: "#0E86C0" }, { label: "Costo", color: "#7CC8E8" }]} />
              <GroupedBars labels={months.map((m) => `${MES[Number(m.slice(5)) - 1]} ${m.slice(2, 4)}`)} caption="Cobrado y costo de envíos por mes"
                series={[{ label: "Cobrado", color: "#0E86C0", values: months.map((m) => byMonth.get(m)!.charged) }, { label: "Costo", color: "#7CC8E8", values: months.map((m) => byMonth.get(m)!.cost) }]} />
            </section>)}
          {carriers.length > 0 && <HBars rows={carriers.map(([name, c]) => ({ name, value: c.n }))} color="#0E86C0" caption="Viajes por fletero" />}
          <TableShell>
            <thead><tr><th className={th}>Fletero</th><th className={`${th} text-right`}>Viajes</th><th className={`${th} text-right`}>Costo</th><th className={`${th} text-right`}>Resultado</th></tr></thead>
            <tbody>{carriers.map(([name, c]) => (
              <tr key={name} className="border-t border-line"><td className={td}>{name}</td><td className={`${td} text-right`}>{c.n}</td><td className={`${td} text-right`}>{money(c.cost)}</td><td className={`${td} text-right`}>{ars(c.result)}</td></tr>))}
              {carriers.length === 0 && <tr><td colSpan={4} className={`${td} text-muted`}>No hay viajes en este período.</td></tr>}
            </tbody>
          </TableShell>
        </>
      )}
    </div>
  );
}
