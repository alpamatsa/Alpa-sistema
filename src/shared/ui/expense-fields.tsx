import { Card, Check, Field, Pick } from "@/shared/ui/edit-form";

export type ExpenseValues = { expense_date?: string; status?: string; category_id?: string | null; subcategory?: string | null; description?: string | null; payment_method_id?: string | null; amount?: number | string | null; currency_code?: string; currency_confirmed?: boolean };

export function ExpenseFields({ v, cats, methods }: { v: ExpenseValues; cats: [string, string][]; methods: [string, string][] }) {
  return (
    <Card title="Gasto">
      <Field name="expense_date" label="Fecha" type="date" value={v.expense_date ?? new Date().toISOString().slice(0, 10)} />
      <Pick name="status" label="Estado" value={v.status ?? "paid"} options={[["paid", "Pagado"], ["pending", "Pendiente"]]} />
      <Pick name="category_id" label="Categoría" value={v.category_id} options={cats} empty="Elegí una categoría" />
      <Field name="subcategory" label="Subcategoría" value={v.subcategory} />
      <Field name="description" label="Descripción" value={v.description} wide />
      <Pick name="payment_method_id" label="Medio de pago" value={v.payment_method_id} options={methods} empty="Sin medio de pago" />
      <Field name="amount" label="Monto" value={v.amount ?? ""} hint="Usá coma o punto para los decimales." />
      <Pick name="currency_code" label="Moneda" value={v.currency_code ?? "ARS"} options={[["ARS", "Pesos (ARS)"], ["USD", "Dólares (USD)"]]} />
      <Check name="currency_confirmed" label="La moneda está confirmada" checked={v.currency_confirmed ?? true} />
    </Card>
  );
}
