import { notFound } from "next/navigation";
import { returnScaffoldAction, setScaffoldTotalAction } from "@/modules/seguros/actions";
import { dash, date } from "@/modules/seguros/constants";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ListHeader, TableShell, td, th } from "@/shared/ui/list-kit";
import { ScaffoldForm } from "./scaffold-form";

const n = (v: unknown) => Number(v ?? 0).toLocaleString("es-AR", { maximumFractionDigits: 2 });

export default async function AndamiosPage() {
  const perms = await getMyPermissions();
  if (!perms.has("scaffolds.read")) notFound();
  const canEdit = perms.has("scaffolds.update");
  const supabase = await createClient();
  const [{ data: bal }, { data: rows }] = await Promise.all([
    supabase.from("v_scaffold_balance").select("*").limit(1).maybeSingle(),
    supabase.from("scaffold_assignments").select("*").is("deleted_at", null).order("returned_on", { ascending: false, nullsFirst: true }).order("from_date", { ascending: false }),
  ]);
  const total = Number(bal?.total_qty ?? 0), used = Number(bal?.in_use ?? 0);
  const free = total - used;
  return (
    <div className="space-y-5">
      <ListHeader title="Andamios" total={null} subtitle="Los andamios son de ALPA. Acá ves cuántos cuerpos hay en cada obra y cuántos quedan libres. Cuando vuelven, tocá “Volvió”." />
      <div className="glass grid grid-cols-3 divide-line rounded-2xl sm:divide-x">
        {([["Cuerpos en total", n(total), ""], ["En obras", n(used), ""], ["Libres", n(free), free < 0 ? "text-danger" : "text-brand-fg"]] as const).map(([k, v, c]) => (
          <div key={k} className="px-4 py-3.5 text-center"><div className="text-xs text-muted">{k}</div><div className={`mt-1 text-lg font-semibold ${c}`}>{v}</div></div>))}
      </div>
      {free < 0 && <p className="text-sm text-danger">Hay más cuerpos asignados que el total. Revisá las cargas o el total.</p>}
      {canEdit && (
        <form action={setScaffoldTotalAction} className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-sm font-medium">Cuerpos propios (total)<input name="total" defaultValue={String(total).replace(".", ",")} className="field block w-32 font-normal" /></label>
          <button className="btn-ghost">Actualizar total</button>
        </form>
      )}
      {(rows ?? []).length === 0 ? <p className="text-sm text-muted">Todavía no hay andamios asignados a obras. Los 9,5 cuerpos figuran como libres.</p> : (
        <TableShell id="tabla-andamios">
          <thead><tr className="border-b border-line">{["Obra", "Tipo", "Cuerpos", "Desde", "Hasta", "Volvió", "Cotización", ""].map((h) => <th key={h} className={`${th} whitespace-nowrap`}>{h}</th>)}</tr></thead>
          <tbody>{(rows ?? []).map((r) => (
            <tr key={String(r.id)} className="border-b border-line last:border-0">
              <td className={td}>{r.site_name}{r.location ? <div className="text-xs text-muted">{r.location}</div> : null}</td>
              <td className={td}>{r.kind === "volquete" ? "Volquete" : "Andamio"}</td>
              <td className={`${td} text-right`}>{n(r.quantity)}</td>
              <td className={`${td} whitespace-nowrap`}>{date(r.from_date)}</td><td className={`${td} whitespace-nowrap`}>{date(r.to_date)}</td>
              <td className={`${td} whitespace-nowrap`}>{r.returned_on ? date(r.returned_on) : <span className="chip">en obra</span>}</td>
              <td className={td}>{dash(r.quote_text)}</td>
              <td className={td}>{canEdit && !r.returned_on && <form action={returnScaffoldAction.bind(null, String(r.id))}><button className="text-sm text-brand-fg hover:underline">Volvió</button></form>}</td>
            </tr>))}</tbody>
        </TableShell>
      )}
      {canEdit && <ScaffoldForm />}
    </div>
  );
}
