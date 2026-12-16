import Link from "next/link";
import { notFound } from "next/navigation";
import { createExpenseAction } from "@/modules/expenses/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { EditForm } from "@/shared/ui/edit-form";
import { ExpenseFields } from "@/shared/ui/expense-fields";

export default async function NuevoGasto() {
  const perms = await getMyPermissions();
  if (!perms.has("expenses.create")) notFound();
  const supabase = await createClient();
  const [{ data: cats }, { data: methods }] = await Promise.all([
    supabase.from("expense_categories").select("id,name,is_sensitive").order("name"),
    supabase.from("payment_methods").select("id,name").order("name"),
  ]);
  const payroll = perms.has("expenses.read_payroll");
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href="/gastos" className="text-sm text-muted hover:underline">Gastos</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Nuevo gasto</h1>
      </header>
      <EditForm action={createExpenseAction} backHref="/gastos" submitLabel="Crear gasto">
        <ExpenseFields v={{}} cats={(cats ?? []).filter((c) => payroll || !c.is_sensitive).map((c) => [c.id as string, c.name as string])} methods={(methods ?? []).map((m) => [m.id as string, m.name as string])} />
      </EditForm>
    </div>
  );
}
