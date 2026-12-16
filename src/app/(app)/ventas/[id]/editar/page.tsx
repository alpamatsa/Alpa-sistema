import Link from "next/link";
import { notFound } from "next/navigation";
import { updateSaleAction } from "@/modules/sales/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { CustomerPick } from "@/shared/ui/customer-pick";
import { Area, Card, Confirm, EditForm, Field, Pick } from "@/shared/ui/edit-form";

const f2 = (n: unknown) => Number(n ?? 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });

export default async function EditarVenta({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("sales.read")) notFound();
  if (!perms.has("sales.update")) {
    return <div className="space-y-3"><h1 className="text-[1.75rem] font-semibold tracking-tight">Editar venta</h1>
      <p className="text-sm text-muted">Tu usuario no tiene permiso para editar ventas.</p><Link href={`/ventas/${id}`} className="btn-ghost inline-flex">Volver</Link></div>;
  }
  const supabase = await createClient();
  const [{ data: s }, { data: lines }] = await Promise.all([
    supabase.from("sales").select("id,number,sale_date,status,notes,customer_id,customer_name_text").eq("id", id).maybeSingle(),
    supabase.from("sale_lines").select("id,line_no,code_text,description,quantity,unit_price,net_total,total").eq("sale_id", id).order("line_no"),
  ]);
  if (!s) notFound();
  let customerName = s.customer_name_text as string | null;
  if (s.customer_id) {
    const { data: p } = await supabase.from("parties").select("name").eq("id", s.customer_id).maybeSingle();
    customerName = (p?.name as string | undefined) ?? customerName;
  }

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href={`/ventas/${id}`} className="text-sm text-muted hover:underline">Venta {String(s.number).padStart(8, "0")}</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Editar venta</h1>
        <p className="max-w-3xl text-sm text-muted">Los costos y el resultado no se editan acá. El neto y el total de la venta se recalculan con los renglones.</p>
      </header>
      <EditForm action={updateSaleAction.bind(null, id)} backHref={`/ventas/${id}`}>
        <Card title="Venta">
          <CustomerPick name="customer_id" initialId={s.customer_id as string | null} initialName={customerName} />
          <Field name="sale_date" label="Fecha" type="date" value={s.sale_date as string} />
          <Pick name="status" label="Estado" value={s.status as string} options={[["confirmed", "Confirmada"], ["draft", "Borrador"], ["cancelled", "Anulada"]]} />
          <Area name="notes" label="Notas" value={s.notes as string | null} />
        </Card>
        <section className="glass rounded-2xl p-5">
          <h2 className="mb-3 text-base font-semibold">Renglones</h2>
          <div className="space-y-3">
            {(lines ?? []).map((l) => (
              <div key={l.id as string} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-2 lg:grid-cols-[7rem_minmax(0,1fr)_6rem_8rem_8rem_8rem]">
                <Field name={`l_${l.id}_code`} label="Código" value={l.code_text as string | null} />
                <Field name={`l_${l.id}_description`} label="Descripción" value={l.description as string} />
                <Field name={`l_${l.id}_quantity`} label="Cantidad" value={f2(l.quantity)} />
                <Field name={`l_${l.id}_unit_price`} label="Precio unitario" value={f2(l.unit_price)} />
                <Field name={`l_${l.id}_net_total`} label="Neto" value={f2(l.net_total)} />
                <Field name={`l_${l.id}_total`} label="Total con IVA" value={f2(l.total)} />
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2"><Confirm name="confirm_amounts" label="Confirmo que quiero cambiar cantidades o importes de esta venta. El cambio queda registrado en la auditoría." /></div>
        </section>
      </EditForm>
    </div>
  );
}
