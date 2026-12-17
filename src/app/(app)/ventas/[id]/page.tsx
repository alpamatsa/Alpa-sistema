import Link from "next/link";
import { notFound } from "next/navigation";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";

type Row = Record<string, string | number | null>;
const ars = (v: unknown) => `$ ${Number(v ?? 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (d: unknown) => (typeof d === "string" && d ? d.split("-").reverse().join("/") : "—");

export default async function VentaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("sales.read")) notFound();
  const showCosts = perms.has("sales.read_costs");
  const supabase = await createClient();
  const [{ data: s }, { data: lines }, { data: del }, { data: remitos }] = await Promise.all([
    supabase.from("v_sale_list").select("*").eq("id", id).maybeSingle(),
    supabase.from("sale_lines").select("id,line_no,code_text,description,quantity,unit_price,net_total,total,variant_id").eq("sale_id", id).order("line_no"),
    supabase.from("v_sale_line_delivery").select("sale_line_id,delivered").eq("sale_id", id),
    supabase.from("remitos").select("id,number,issue_date,status,packages").eq("sale_id", id).is("deleted_at", null).order("number"),
  ]);
  const delivered = new Map((del ?? []).map((x) => [String(x.sale_line_id), Number(x.delivered)]));
  const canRemito = perms.has("sales.update") || perms.has("logistics.create");
  if (!s) notFound();
  const ls = (lines ?? []) as Row[];
  const costs = new Map<string, Row>();
  if (showCosts && ls.length) {
    const { data: c } = await supabase.from("sale_line_costs").select("line_id,cost_total,cmv_total,result").in("line_id", ls.map((l) => String(l.id)));
    for (const x of (c ?? []) as Row[]) costs.set(String(x.line_id), x);
  }
  const r = s as Row;
  const totalResult = [...costs.values()].reduce((a, c) => a + Number(c.result ?? 0), 0);

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/ventas" className="text-sm text-muted hover:underline">Ventas</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Venta {String(r.number).padStart(8, "0")}</h1>
        <p className="text-sm text-muted">{date(r.sale_date)} · {r.customer_name}{!r.customer_id && " (sin vincular a un cliente)"}</p>
        {perms.has("sales.update") && <Link href={`/ventas/${id}/editar`} className="btn-primary mt-2 inline-flex">Editar venta</Link>}
        <a href={`/ventas/${id}/pdf`} target="_blank" rel="noreferrer" className="btn-ghost mt-2 ml-2 inline-flex">Ver PDF</a>
        {canRemito && r.status !== "cancelled" && <Link href={`/ventas/${id}/remito`} className="btn-ghost mt-2 ml-2 inline-flex">Crear remito</Link>}
      </header>

      <section className="glass rounded-2xl p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-muted">
              <th className="py-2 pr-3">Código</th><th className="pr-3">Descripción</th><th className="pr-3 text-right">Cant.</th><th className="pr-3 text-right">Remitido</th><th className="pr-3 text-right">Precio unit.</th>
              <th className="pr-3 text-right">Neto</th><th className={`${showCosts ? "pr-3 " : ""}text-right`}>Total con IVA</th>
              {showCosts && <><th className="pr-3 text-right">Costo</th><th className="text-right">Resultado</th></>}
            </tr></thead>
            <tbody>{ls.map((l) => {
              const c = costs.get(String(l.id));
              return (
                <tr key={String(l.line_no)} className="border-t border-line align-top">
                  <td className="py-2 pr-3 font-mono text-xs">{l.code_text ?? ""}</td><td className="pr-3">{l.description}</td>
                  <td className="pr-3 text-right">{Number(l.quantity).toLocaleString("es-AR")}</td><td className="pr-3 text-right">{(delivered.get(String(l.id)) ?? 0).toLocaleString("es-AR", { maximumFractionDigits: 4 })}</td><td className="pr-3 text-right">{ars(l.unit_price)}</td>
                  <td className="pr-3 text-right">{ars(l.net_total)}</td><td className={`${showCosts ? "pr-3 " : ""}text-right`}>{ars(l.total)}</td>
                  {showCosts && <><td className="pr-3 text-right">{ars(c?.cmv_total)}</td><td className="text-right">{ars(c?.result)}</td></>}
                </tr>);
            })}</tbody>
          </table>
        </div>
        <dl className="mt-5 ml-auto max-w-sm space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-muted">Neto</dt><dd>{ars(r.net_total)}</dd></div>
          <div className="flex justify-between border-t border-line pt-2 text-base font-semibold"><dt>Total con IVA</dt><dd>{ars(r.total)}</dd></div>
          {showCosts && <div className="flex justify-between pt-1"><dt className="text-muted">Resultado</dt><dd>{ars(totalResult)}</dd></div>}
        </dl>
      </section>
      {(remitos ?? []).length > 0 && (
        <section className="glass space-y-2 rounded-2xl p-5">
          <h2 className="text-base font-semibold">Remitos</h2>
          <ul className="space-y-1 text-sm">{(remitos ?? []).map((m) => (
            <li key={m.id as string}><Link href={`/remitos/${m.id}`} className="text-brand-fg hover:underline">Remito {String(m.number).padStart(8, "0")}</Link> · {date(m.issue_date)}{m.packages ? ` · ${m.packages} bultos` : ""}{m.status === "cancelled" && <span className="text-danger"> · Anulado</span>}</li>))}</ul>
        </section>
      )}
    </div>
  );
}
