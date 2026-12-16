import Link from "next/link";
import { ExportPanel } from "@/shared/ui/export-panel";
import { ColumnPicker, type PickerColumn } from "@/shared/ui/column-picker";

const EXPORT_DATE: Record<string, string> = { clientes: "Fecha de alta", proveedores: "Fecha de alta", productos: "Fecha de alta", presupuestos: "Fecha de emisión", ventas: "Fecha de la venta", compras: "Fecha de emisión", gastos: "Fecha del gasto" };
const label = "block space-y-1.5 text-sm font-medium";

export function TextF({ name, title, value, placeholder, type = "text" }: { name: string; title: string; value: string; placeholder?: string; type?: string }) {
  return <label className={label}>{title}<input type={type} name={name} defaultValue={value} placeholder={placeholder} className="field w-full font-normal" /></label>;
}

export function SelectF({ name, title, value, options, all = "Todos" }: { name: string; title: string; value: string; options: (string | [string, string])[]; all?: string }) {
  return (
    <label className={label}>{title}
      <select name={name} defaultValue={value} className="field w-full font-normal">
        <option value="">{all}</option>
        {options.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{t}</option>; })}
      </select>
    </label>
  );
}

/** Panel "Filtros" plegable (queda abierto si hay filtros activos) + selector de columnas a la derecha. */
export function FilterPanel({ active, tableId, columns, exportList, children }: { active: boolean; tableId: string; columns: PickerColumn[]; exportList?: string; children: React.ReactNode }) {
  return (
    <div className="relative">
      <div className="absolute right-0 top-0 z-10 flex gap-2">
        {exportList && <ExportPanel list={exportList} dateLabel={EXPORT_DATE[exportList] ?? "Fecha"} />}
        <ColumnPicker tableId={tableId} columns={columns} />
      </div>
      <details open={active}>
        <summary className="btn-primary cursor-pointer list-none">Filtros{active && " (activos)"}</summary>
        <form method="get" className="glass mt-3 rounded-2xl p-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
          <div className="mt-5 flex items-center justify-end gap-3">
            {active && <Link href="?" className="text-sm text-brand-fg underline">Limpiar filtros</Link>}
            <button type="submit" className="btn-primary">Buscar</button>
          </div>
        </form>
      </details>
    </div>
  );
}

export const unique = (a: (string | null | undefined)[]) =>
  [...new Set(a.filter((x): x is string => !!x))].sort((x, y) => x.localeCompare(y, "es"));
