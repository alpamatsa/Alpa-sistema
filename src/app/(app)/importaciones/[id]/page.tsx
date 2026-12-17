import Link from "next/link";
import { notFound } from "next/navigation";
import { addCostAction, createProductFromItemAction, receiveStockAction, removeCostAction, removeItemAction, setStatusAction, updateShipmentAction } from "@/modules/imports/actions";
import { CONCEPTS, STATUSES, STATUS_LABEL } from "@/modules/imports/constants";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { EditForm } from "@/shared/ui/edit-form";
import { TableShell, td, th } from "@/shared/ui/list-kit";
import { ItemAdder } from "./item-adder";
import { ShipmentFields } from "../shipment-fields";

const ars = (v: unknown) => (v === null || v === undefined ? "—" : `$ ${Number(v).toLocaleString("es-AR", { maximumFractionDigits: 0 })}`);
const n = (v: unknown, d = 2) => (v === null || v === undefined ? "—" : Number(v).toLocaleString("es-AR", { maximumFractionDigits: d }));
const section = "glass space-y-3 rounded-2xl p-5";
const lbl = "block space-y-1.5 text-sm font-medium";

export default async function ImportacionFicha({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { id } = await params;
  const { err } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("purchases.read")) notFound();
  const canEdit = perms.has("purchases.update");
  const supabase = await createClient();
  const [{ data: s }, { data: items }, { data: costs }, { data: flags }] = await Promise.all([
    supabase.from("v_import_shipment_list").select("*").eq("id", id).maybeSingle(),
    supabase.from("v_import_item_costs").select("*").eq("shipment_id", id).order("line_no"),
    supabase.from("import_shipment_costs").select("*").eq("shipment_id", id).is("deleted_at", null).order("created_at"),
    supabase.from("import_shipment_items").select("id,variant_id,stock_moved_at").eq("shipment_id", id).is("deleted_at", null),
  ]);
  if (!s) notFound();
  const { data: full } = await supabase.from("import_shipments").select("exchange_rate_source,notes,supplier_name_text").eq("id", id).maybeSingle();
  const rows = (items ?? []) as Record<string, unknown>[];
  const cs = (costs ?? []) as Record<string, unknown>[];
  const flag = new Map((flags ?? []).map((f) => [f.id as string, f as { variant_id: string | null; stock_moved_at: string | null }]));
  const canStock = perms.has("stock.create") && canEdit;
  const toEnter = rows.filter((r) => flag.get(r.id as string)?.variant_id && !flag.get(r.id as string)?.stock_moved_at);
  const unlinked = rows.filter((r) => !flag.get(r.id as string)?.variant_id);
  const goodsArs = rows.reduce((a, r) => a + Number(r.goods_ars ?? 0), 0);
  const costsArs = cs.reduce((a, c) => a + Number(c.amount) * Number(c.exchange_rate ?? 1), 0);
  const landed = rows.reduce((a, r) => a + Number(r.landed_total_ars ?? 0), 0);
  const noRate = s.exchange_rate === null && s.currency_code !== "ARS";
  const byConcept = new Map<string, number>();
  for (const c of cs) byConcept.set(c.concept as string, (byConcept.get(c.concept as string) ?? 0) + Number(c.amount) * Number(c.exchange_rate ?? 1));
  const status = s.status as string;
  const idx = (STATUSES as readonly string[]).indexOf(status);
  const prev = idx > 0 ? STATUSES[idx - 1] : null, next = idx >= 0 && idx < STATUSES.length - 1 ? STATUSES[idx + 1] : null;
  const kpi = (label: string, value: string, hint?: string) => (
    <div className="glass rounded-2xl px-4 py-3.5"><div className="text-xs text-muted">{label}</div><div className="mt-1 text-xl font-semibold tabular-nums">{value}</div>{hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}</div>);

  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/importaciones" className="text-sm text-muted hover:underline">Importaciones</Link>
          {canEdit && status !== "CANCELADO" && (
            <div className="flex flex-wrap gap-2">
              {prev && <form action={setStatusAction.bind(null, id, prev)}><button type="submit" className="btn-ghost py-1.5">← Volver a {STATUS_LABEL[prev]}</button></form>}
              {next && <form action={setStatusAction.bind(null, id, next)}><button type="submit" className="btn-primary py-1.5">Pasar a {STATUS_LABEL[next]} →</button></form>}
            </div>
          )}
        </div>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">IMP-{String(s.number).padStart(4, "0")} <span className="text-base font-normal text-muted">{(s.supplier_name as string) ?? "Sin proveedor"}{s.reference ? ` · ${s.reference}` : ""}</span> <span className="chip align-middle">{STATUS_LABEL[status] ?? status}</span></h1>
        {err && <p role="alert" className="text-sm text-danger">{err}</p>}
        {noRate && <p className="text-sm text-amber-700 dark:text-amber-300">Falta el tipo de cambio de la mercadería: hasta cargarlo no se calcula el costo final.</p>}
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpi("Mercadería", `${n(s.fob_total, 0)} ${s.currency_code}`, s.exchange_rate ? `${ars(goodsArs)} al tipo de cambio ${n(s.exchange_rate, 4)}` : "Sin tipo de cambio")}
        {kpi("Costos de importación", ars(costsArs), `${cs.length} ${cs.length === 1 ? "costo cargado" : "costos cargados"}`)}
        {kpi("Costo total puesto en depósito", noRate ? "—" : ars(landed), "Mercadería + costos")}
        {kpi("Recargo sobre la mercadería", !noRate && goodsArs > 0 ? `${n((costsArs / goodsArs) * 100, 1)} %` : "—", "Costos ÷ mercadería")}
      </div>

      <EditForm action={updateShipmentAction.bind(null, id)} backHref="/importaciones">
        <fieldset disabled={!canEdit} className="space-y-5">
          <ShipmentFields v={{ ...s, exchange_rate_source: full?.exchange_rate_source, notes: full?.notes, supplier_name_text: full?.supplier_name_text }} />
        </fieldset>
      </EditForm>

      <section className={section}>
        <h2 className="text-base font-semibold">Productos y costo final</h2>
        <p className="text-sm text-muted">Los costos se reparten entre los productos en proporción a su valor. El costo final unitario es lo que cuesta cada unidad puesta en el depósito, en pesos.</p>
        <TableShell>
          <thead><tr><th className={th}>Producto</th><th className={`${th} text-right`}>Cantidad</th><th className={`${th} text-right`}>Precio ({s.currency_code as string})</th><th className={`${th} text-right`}>Valor ({s.currency_code as string})</th>
            <th className={`${th} text-right`}>Mercadería (ARS)</th><th className={`${th} text-right`}>Costos asignados</th><th className={`${th} text-right`}>Costo final unitario</th>{canEdit && <th className={th}></th>}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id as string} className="border-t border-line">
              <td className={td}>{r.code_text ? <span className="mr-2 font-mono text-xs text-muted">{r.code_text as string}</span> : null}{r.description as string}
                {!flag.get(r.id as string)?.variant_id && (perms.has("products.create") && canEdit
                  ? <form action={createProductFromItemAction.bind(null, id, r.id as string)} className="mt-1"><button type="submit" className="text-xs text-brand-fg underline">Crear producto</button></form>
                  : <span className="chip ml-2">sin producto</span>)}
                {flag.get(r.id as string)?.stock_moved_at && <span className="chip ml-2">en stock</span>}</td>
              <td className={`${td} text-right`}>{n(r.quantity, 4)}</td><td className={`${td} text-right`}>{n(r.unit_price)}</td><td className={`${td} text-right`}>{n(r.fob_total)}</td>
              <td className={`${td} text-right`}>{ars(r.goods_ars)}</td><td className={`${td} text-right`}>{ars(r.allocated_costs_ars)}</td>
              <td className={`${td} text-right font-medium`}>{r.landed_unit_ars === null ? "—" : `$ ${n(r.landed_unit_ars)}`}</td>
              {canEdit && <td className={td}><form action={removeItemAction.bind(null, id, r.id as string)}><button type="submit" className="text-xs text-muted hover:text-danger">Quitar</button></form></td>}
            </tr>))}
            {rows.length === 0 && <tr><td colSpan={8} className={`${td} text-muted`}>Todavía no hay productos.</td></tr>}
          </tbody>
        </TableShell>
        {canEdit && <ItemAdder shipmentId={id} currency={s.currency_code as string} />}
      </section>

      <section className={section}>
        <h2 className="text-base font-semibold">Costos de importación</h2>
        <p className="text-sm text-muted">Cargá acá lo que se paga por traer la mercadería. Los impuestos que después se recuperan (IVA de importación y percepciones) no se cargan: no son costo. Pendiente de validación con el contador.</p>
        <TableShell>
          <thead><tr><th className={th}>Concepto</th><th className={th}>Detalle</th><th className={th}>Fecha</th><th className={`${th} text-right`}>Importe</th><th className={`${th} text-right`}>Tipo de cambio</th><th className={`${th} text-right`}>En pesos</th>{canEdit && <th className={th}></th>}</tr></thead>
          <tbody>{cs.map((c) => (
            <tr key={c.id as string} className="border-t border-line">
              <td className={td}>{CONCEPTS[c.concept as string]}</td><td className={td}>{[c.description, c.supplier_text].filter(Boolean).join(" · ") || "—"}</td>
              <td className={td}>{typeof c.cost_date === "string" ? c.cost_date.split("-").reverse().join("/") : "—"}</td>
              <td className={`${td} text-right`}>{n(c.amount)} {c.currency_code as string}</td><td className={`${td} text-right`}>{c.exchange_rate ? n(c.exchange_rate, 4) : "—"}</td>
              <td className={`${td} text-right`}>{ars(Number(c.amount) * Number(c.exchange_rate ?? 1))}</td>
              {canEdit && <td className={td}><form action={removeCostAction.bind(null, id, c.id as string)}><button type="submit" className="text-xs text-muted hover:text-danger">Quitar</button></form></td>}
            </tr>))}
            {cs.length === 0 && <tr><td colSpan={7} className={`${td} text-muted`}>Todavía no hay costos cargados.</td></tr>}
          </tbody>
        </TableShell>
        {byConcept.size > 0 && <p className="text-sm text-muted">Por concepto: {[...byConcept.entries()].map(([k, v]) => `${CONCEPTS[k]} ${ars(v)}`).join(" · ")}</p>}
        {canEdit && (
          <form action={addCostAction.bind(null, id)} className="grid items-end gap-2 rounded-xl border border-line p-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className={lbl}>Concepto<select name="concept" className="field w-full font-normal">{Object.entries(CONCEPTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className={lbl}>Detalle<input name="description" className="field w-full font-normal" /></label>
            <label className={lbl}>Importe<input name="amount" inputMode="decimal" required className="field w-full text-right font-normal" /></label>
            <label className={lbl}>Moneda<select name="currency_code" defaultValue="USD" className="field w-full font-normal"><option value="USD">USD</option><option value="CNY">CNY</option><option value="EUR">EUR</option><option value="ARS">ARS</option></select></label>
            <label className={lbl}>Tipo de cambio<input name="exchange_rate" inputMode="decimal" placeholder="Si no es en pesos" className="field w-full text-right font-normal" /></label>
            <label className={lbl}>Fecha<input name="cost_date" type="date" className="field w-full font-normal" /></label>
            <label className={lbl}>Proveedor del servicio<input name="supplier_text" className="field w-full font-normal" /></label>
            <button type="submit" className="btn-primary">Agregar costo</button>
          </form>
        )}
      </section>

      {(status === "EN_DEPOSITO" || status === "CERRADO") && (
        <section className={section}>
          <h2 className="text-base font-semibold">Ingreso a stock · Depósito Escobar</h2>
          {toEnter.length === 0 && unlinked.length === 0 && <p className="text-sm text-muted">{s.item_count ? "Todo el stock de esta importación ya está ingresado." : "No hay productos cargados."}</p>}
          {toEnter.length > 0 && (
            <>
              <p className="text-sm text-muted">Esto va a sumar al Depósito Escobar:</p>
              <ul className="space-y-0.5 text-sm">{toEnter.map((r) => <li key={r.id as string}><span className="font-medium tabular-nums">{n(r.quantity, 4)}</span> × {r.description as string}</li>)}</ul>
            </>
          )}
          {unlinked.length > 0 && <p className="text-sm text-amber-700 dark:text-amber-300">{unlinked.length} {unlinked.length === 1 ? "renglón no tiene" : "renglones no tienen"} producto vinculado y no van a sumar hasta que los crees o los vincules con “Crear producto”.</p>}
          {toEnter.length > 0 && (canStock ? (
            <form action={receiveStockAction.bind(null, id)} className="space-y-3">
              <label className="flex items-start gap-2 rounded-xl border border-line p-3 text-sm"><input type="checkbox" name="confirm" className="mt-0.5 h-4 w-4" />Confirmo que estas cantidades llegaron al Depósito Escobar. Se registran como movimientos de entrada y no se pueden borrar (un error se corrige con una salida).</label>
              <button type="submit" className="btn-primary">Ingresar a stock</button>
            </form>
          ) : <p className="text-sm text-muted">Tu usuario no tiene permiso para ingresar stock.</p>)}
        </section>
      )}

      {canEdit && status !== "CANCELADO" && (
        <form action={setStatusAction.bind(null, id, "CANCELADO")} className={section}>
          <h2 className="text-base font-semibold">Cancelar importación</h2>
          <p className="text-sm text-muted">La importación queda marcada como cancelada, pero se conserva con todo su detalle.</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirm" className="h-4 w-4" />Confirmo que quiero cancelar esta importación</label>
          <button type="submit" className="btn-ghost text-danger">Cancelar importación</button>
        </form>
      )}
    </div>
  );
}
