import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelRemitoAction } from "@/modules/remitos/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";

const date = (d: unknown) => (typeof d === "string" && d ? d.split("-").reverse().join("/") : "—");

export default async function RemitoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { id } = await params;
  const { err } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = await getMyPermissions();
  if (!(perms.has("logistics.read") || perms.has("sales.read"))) notFound();
  const supabase = await createClient();
  const { data: r } = await supabase.from("remitos").select("id,number,sale_id,issue_date,delivery_address,contact_text,packages,notes,status,warehouse_id").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!r) notFound();
  const [{ data: lines }, { data: s }, { data: wh }] = await Promise.all([
    supabase.from("remito_lines").select("line_no,code_text,description,quantity,observations").eq("remito_id", id).order("line_no"),
    supabase.from("v_sale_list").select("number,customer_name").eq("id", r.sale_id).maybeSingle(),
    r.warehouse_id ? supabase.from("warehouses").select("name").eq("id", r.warehouse_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const canCancel = r.status === "issued" && (perms.has("logistics.update") || perms.has("sales.update"));
  const num = String(r.number).padStart(8, "0");
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href={`/ventas/${r.sale_id}`} className="text-sm text-muted hover:underline">Venta {s ? String(s.number).padStart(8, "0") : ""}</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Remito {num}{r.status === "cancelled" && <span className="ml-2 text-base text-danger">Anulado</span>}</h1>
        <p className="text-sm text-muted">{date(r.issue_date)} · {s?.customer_name ?? ""}</p>
        {err && <p role="alert" className="text-sm text-danger">{err}</p>}
        <a href={`/remitos/${id}/pdf`} target="_blank" rel="noreferrer" className="btn-primary mt-2 inline-flex">Ver PDF</a>
      </header>
      <section className="glass space-y-3 rounded-2xl p-5">
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div><dt className="text-muted">Domicilio de entrega</dt><dd>{r.delivery_address || "—"}</dd></div>
          <div><dt className="text-muted">Contacto</dt><dd>{r.contact_text || "—"}</dd></div>
          <div><dt className="text-muted">Depósito</dt><dd>{wh?.name ? `${wh.name}${r.status === "cancelled" ? " (stock devuelto)" : ""}` : "Sin movimiento de stock"}</dd></div>
          <div><dt className="text-muted">Total de bultos</dt><dd>{r.packages ?? "—"}</dd></div>
          {r.notes && <div><dt className="text-muted">Observaciones</dt><dd>{r.notes}</dd></div>}
        </dl>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-muted"><th className="py-2 pr-3">Código</th><th className="pr-3">Producto</th><th className="pr-3">Observaciones</th><th className="text-right">Cantidad</th></tr></thead>
          <tbody>{(lines ?? []).map((l) => (
            <tr key={l.line_no as number} className="border-t border-line"><td className="py-2 pr-3 font-mono text-xs">{l.code_text}</td><td className="pr-3">{l.description}</td><td className="pr-3">{l.observations}</td><td className="text-right">{Number(l.quantity).toLocaleString("es-AR", { maximumFractionDigits: 4 })}</td></tr>))}</tbody>
        </table>
      </section>
      {canCancel && (
        <form action={cancelRemitoAction.bind(null, id)} className="glass space-y-3 rounded-2xl p-5">
          <h2 className="text-base font-semibold">Anular remito</h2>
          <p className="text-sm text-muted">Las cantidades vuelven a quedar pendientes en la venta y el stock vuelve al depósito. El remito se conserva marcado como anulado.</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirm" className="h-4 w-4" />Confirmo que quiero anular este remito</label>
          <button type="submit" className="btn-ghost text-danger">Anular remito</button>
        </form>
      )}
    </div>
  );
}
