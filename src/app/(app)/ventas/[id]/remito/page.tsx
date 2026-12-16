import Link from "next/link";
import { notFound } from "next/navigation";
import { createRemitoAction } from "@/modules/remitos/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";

type Row = Record<string, string | number | null>;
const qty = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 4 });
const inp = "field w-full font-normal";

export default async function NuevoRemito({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { id } = await params;
  const { err } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("sales.read") || !(perms.has("logistics.create") || perms.has("sales.update"))) notFound();
  const supabase = await createClient();
  const [{ data: s }, { data: lines }, { data: del }] = await Promise.all([
    supabase.from("v_sale_list").select("id,number,customer_id,customer_name,status").eq("id", id).maybeSingle(),
    supabase.from("sale_lines").select("id,line_no,code_text,description,quantity").eq("sale_id", id).order("line_no"),
    supabase.from("v_sale_line_delivery").select("sale_line_id,delivered").eq("sale_id", id),
  ]);
  if (!s) notFound();
  const done = new Map((del ?? []).map((d) => [String(d.sale_line_id), Number(d.delivered)]));
  let address = "", contact = "";
  if (s.customer_id) {
    const { data: p } = await supabase.from("v_party_list").select("street,locality,province,contact_name,contact_phone,contact_mobile").eq("party_id", s.customer_id).maybeSingle();
    if (p) {
      address = [p.street, p.locality, p.province].filter(Boolean).join(", ");
      contact = [p.contact_name, p.contact_mobile ?? p.contact_phone].filter(Boolean).join(" · ");
    }
  }
  const ls = ((lines ?? []) as Row[]).map((l) => ({ ...l, pending: Number(l.quantity) - (done.get(String(l.id)) ?? 0) })) as (Row & { pending: number })[];
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  const num = String(s.number).padStart(8, "0");
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href={`/ventas/${id}`} className="text-sm text-muted hover:underline">Venta {num}</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Crear remito</h1>
        <p className="text-sm text-muted">{String(s.customer_name ?? "")}. Poné la cantidad que sale en este remito; el resto queda pendiente para otro remito.</p>
        {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      </header>
      <form action={createRemitoAction.bind(null, id)} className="space-y-5">
        <section className="glass rounded-2xl p-5">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-muted"><th className="py-2 pr-3">Código</th><th className="pr-3">Producto</th><th className="pr-3 text-right">Vendido</th><th className="pr-3 text-right">Ya remitido</th><th className="pr-3 text-right">Pendiente</th><th className="pr-3">Cantidad</th><th>Observaciones</th></tr></thead>
              <tbody>{ls.map((l) => (
                <tr key={String(l.id)} className="border-t border-line align-top">
                  <td className="py-2 pr-3 font-mono text-xs">{l.code_text ?? ""}</td><td className="pr-3">{l.description}</td>
                  <td className="pr-3 text-right">{qty(Number(l.quantity))}</td><td className="pr-3 text-right">{qty(Number(l.quantity) - l.pending)}</td><td className="pr-3 text-right">{qty(l.pending)}</td>
                  <td className="pr-3">{l.pending > 0 ? <input name={`q_${l.id}`} inputMode="decimal" defaultValue={qty(l.pending)} aria-label={`Cantidad de ${l.description}`} className={`${inp} w-24 text-right`} /> : <span className="text-muted">Completo</span>}</td>
                  <td>{l.pending > 0 && <input name={`o_${l.id}`} aria-label="Observaciones" className={inp} />}</td>
                </tr>))}</tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted">Dejá la cantidad vacía o en 0 para no incluir ese producto.</p>
        </section>
        <section className="glass grid gap-4 rounded-2xl p-5 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm font-medium">Fecha<input type="date" name="issue_date" defaultValue={today} className={inp} /></label>
          <label className="space-y-1.5 text-sm font-medium">Total de bultos<input name="packages" inputMode="numeric" className={inp} /></label>
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">Domicilio de entrega<input name="address" defaultValue={address} className={inp} /></label>
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">Contacto<input name="contact" defaultValue={contact} className={inp} /></label>
          <label className="space-y-1.5 text-sm font-medium sm:col-span-2">Observaciones<textarea name="notes" rows={2} className={inp} /></label>
        </section>
        <div className="flex justify-end gap-3"><Link href={`/ventas/${id}`} className="btn-ghost">Cancelar</Link><button type="submit" className="btn-primary">Crear remito</button></div>
      </form>
    </div>
  );
}
