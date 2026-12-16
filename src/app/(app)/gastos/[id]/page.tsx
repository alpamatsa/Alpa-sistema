import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteExpenseAction, updateExpenseAction } from "@/modules/expenses/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { EditForm } from "@/shared/ui/edit-form";
import { ExpenseFields } from "@/shared/ui/expense-fields";

export default async function GastoFicha({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { id } = await params;
  const { err } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("expenses.read")) notFound();
  const canEdit = perms.has("expenses.update");
  const supabase = await createClient();
  const [{ data: d }, { data: cats }, { data: methods }] = await Promise.all([
    supabase.from("v_expense_list").select("*").eq("id", id).maybeSingle(),
    supabase.from("expense_categories").select("id,name,is_sensitive").order("name"),
    supabase.from("payment_methods").select("id,name").order("name"),
  ]);
  if (!d) notFound();
  const payroll = perms.has("expenses.read_payroll");
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/gastos" className="text-sm text-muted hover:underline">Gastos</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Gasto {d.number ? `Nº ${d.number}` : "nuevo"} <span className="text-base font-normal text-muted">{d.category_name}</span></h1>
        {!canEdit && <p className="text-sm text-muted">Tu usuario puede ver este gasto pero no editarlo.</p>}
      </header>
      <EditForm action={updateExpenseAction.bind(null, id)} backHref="/gastos">
        <fieldset disabled={!canEdit} className="space-y-5">
          <ExpenseFields v={d} cats={(cats ?? []).filter((c) => payroll || !c.is_sensitive).map((c) => [c.id as string, c.name as string])} methods={(methods ?? []).map((m) => [m.id as string, m.name as string])} />
        </fieldset>
      </EditForm>
      {perms.has("expenses.delete") && (
        <form action={deleteExpenseAction.bind(null, id)} className="glass space-y-3 rounded-2xl p-5">
          <h2 className="text-base font-semibold">Eliminar gasto</h2>
          <p className="text-sm text-muted">El gasto deja de aparecer en la lista, pero queda guardado y registrado en la auditoría.</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirm" className="h-4 w-4" />Confirmo que quiero eliminar este gasto</label>
          {err === "confirmar" && <p role="alert" className="text-sm text-danger">Tildá la confirmación para eliminar.</p>}
          <button type="submit" className="btn-ghost text-danger">Eliminar gasto</button>
        </form>
      )}
    </div>
  );
}
