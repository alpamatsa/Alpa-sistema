import Link from "next/link";
import { notFound } from "next/navigation";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader, PAGE_SIZE, Pagination, SearchBox, TableShell, cleanQuery, pageFrom, td, th } from "@/shared/ui/list-kit";

const n = (v: unknown, d = 2) => (v === null || v === undefined ? "—" : Number(v).toLocaleString("es-AR", { maximumFractionDigits: d }));

export default async function MaterialesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const perms = await getMyPermissions();
  if (!perms.has("logistics.read")) notFound();
  const q = cleanQuery(sp.q);
  const estado = cleanQuery(sp.estado);
  const page = pageFrom(sp.page);
  const from = (page - 1) * PAGE_SIZE;
  const supabase = await createClient();
  let query = supabase.from("logistics_materials").select("*", { count: "exact" }).order("category", { nullsFirst: false }).order("name").range(from, from + PAGE_SIZE - 1);
  if (q) query = query.or(`name.ilike.%${q}%,id.ilike.%${q}%,category.ilike.%${q}%,contagram_codes.ilike.%${q}%`);
  if (estado === "pend") query = query.neq("status", "OK");
  const { data, count, error } = await query;
  return (
    <div className="space-y-5">
      <header><Link href="/logistica" className="text-sm text-muted hover:underline">Logística</Link></header>
      <ListHeader title="Materiales" total={error ? null : count ?? 0}
        subtitle="Datos logísticos de cada material (peso, largo, unidad de flete) con los códigos de producto a los que aplican. Lo que figura “a confirmar” se completa con el depósito." />
      <SearchBox q={q} placeholder="Buscar por nombre, categoría o código" extra={
        <select name="estado" defaultValue={estado} aria-label="Estado" className="field">
          <option value="">Todos</option><option value="pend">Solo pendientes de validar</option>
        </select>} />
      {error ? <ErrorBox message={error.message} /> : (
        <TableShell>
          <thead><tr><th className={th}>Material</th><th className={th}>Categoría</th><th className={th}>Presentación</th><th className={`${th} text-right`}>Peso (kg)</th><th className={th}>Base del peso</th><th className={`${th} text-right`}>Largo (m)</th><th className={th}>Códigos</th><th className={th}>Estado</th></tr></thead>
          <tbody>{(data ?? []).map((m) => (
            <tr key={m.id as string} className="border-t border-line">
              <td className={`${td} font-medium`}>{m.name as string}{m.notes ? <span className="block max-w-xs text-xs font-normal text-muted">{m.notes as string}</span> : null}</td>
              <td className={td}>{(m.category as string) ?? "—"}</td>
              <td className={td}>{(m.presentation as string) ?? "a confirmar"}</td>
              <td className={`${td} text-right`}>{m.weight_kg === null ? <span className="text-muted">a confirmar</span> : n(m.weight_kg, 3)}</td>
              <td className={td}>{(m.weight_basis as string) ?? "—"}</td>
              <td className={`${td} text-right`}>{n(m.length_m, 3)}</td>
              <td className={`${td} font-mono text-xs`}>{(m.contagram_codes as string) ?? "—"}</td>
              <td className={td}>{m.status === "OK" ? "Completo" : m.status === "VALIDAR" ? "A validar" : "Incompleto"}</td>
            </tr>))}
            {(data ?? []).length === 0 && <tr><td colSpan={8} className={`${td} text-muted`}>No hay materiales para este filtro.</td></tr>}
          </tbody>
        </TableShell>
      )}
      <Pagination page={page} total={count ?? 0} params={{ q, estado }} />
    </div>
  );
}
