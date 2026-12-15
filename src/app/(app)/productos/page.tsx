import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader, Missing, PAGE_SIZE, Pagination, SearchBox, TableShell, cleanQuery, pageFrom, td, th } from "@/shared/ui/list-kit";

const STATUS: Record<string, string> = { active: "Activo", inactive: "Inactivo", review: "Por revisar" };
const num = (v: number | null, unit: string) => (v === null || v === undefined ? "—" : `${Number(v).toLocaleString("es-AR")} ${unit}`);

export default async function ProductosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = cleanQuery(sp.q);
  const page = pageFrom(sp.page);
  const estado = typeof sp.estado === "string" && STATUS[sp.estado] ? sp.estado : "";
  const incomplete = sp.incompletos === "1";
  const from = (page - 1) * PAGE_SIZE;

  const supabase = await createClient();
  let query = supabase.from("product_variants_effective")
    .select("variant_id,code,name,status,kind,length_mm,width_mm,thickness_mm,weight_kg,weight_basis,default_supplier_id", { count: "exact" })
    .order("code").range(from, from + PAGE_SIZE - 1);
  if (q) query = query.or(`name.ilike.%${q}%,code.ilike.%${q}%`);
  if (estado) query = query.eq("status", estado);
  const { data, count, error } = await query;

  const ids = (data ?? []).map((r) => r.variant_id as string);
  const supIds = [...new Set((data ?? []).map((r) => r.default_supplier_id as string | null).filter(Boolean))] as string[];
  const [{ data: quality }, { data: sups }] = await Promise.all([
    ids.length ? supabase.from("v_variant_data_quality").select("variant_id,missing").in("variant_id", ids) : Promise.resolve({ data: [] }),
    supIds.length ? supabase.from("parties").select("id,name").in("id", supIds) : Promise.resolve({ data: [] }),
  ]);
  const qMap = new Map((quality ?? []).map((x) => [x.variant_id as string, x.missing as string[]]));
  const sMap = new Map((sups ?? []).map((x) => [x.id as string, x.name as string]));
  const rows = (data ?? []).filter((r) => !incomplete || (qMap.get(r.variant_id as string) ?? []).length > 0);

  return (
    <div className="space-y-5">
      <ListHeader title="Productos" total={error ? null : count ?? 0}
        subtitle="Vista de solo lectura de las variantes importadas de Contagram. Las medidas y el peso en blanco quedan “a confirmar”: no se inventaron. Los conflictos entre Contagram y logística están anotados en la importación y todavía no se resolvieron." />
      <SearchBox q={q} placeholder="Buscar por nombre o código…" extra={
        <>
          <select name="estado" defaultValue={estado} aria-label="Estado" className="rounded-md border border-line bg-bg px-2 py-2 text-sm">
            <option value="">Todos los estados</option>
            {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <label className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="incompletos" value="1" defaultChecked={incomplete} /> Solo con datos a confirmar</label>
        </>} />
      {error ? <ErrorBox message={error.message} /> : rows.length === 0 ? <p className="text-sm text-muted">No hay resultados.</p> : (
        <TableShell>
          <thead><tr className="border-b border-line">
            <th className={th}>Código</th><th className={th}>Nombre</th><th className={th}>Estado</th><th className={th}>Proveedor</th>
            <th className={th}>Largo</th><th className={th}>Ancho</th><th className={th}>Espesor</th><th className={th}>Peso</th><th className={th}>A confirmar</th>
          </tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.variant_id as string} className="border-b border-line last:border-0">
              <td className={`${td} whitespace-nowrap font-mono text-xs`}>{r.code}</td>
              <td className={td}>{r.name}{r.kind === "service" && <span className="ml-2 text-xs text-muted">servicio</span>}</td>
              <td className={`${td} whitespace-nowrap`}>{STATUS[r.status as string] ?? r.status}</td>
              <td className={td}>{r.default_supplier_id ? sMap.get(r.default_supplier_id as string) ?? "—" : "—"}</td>
              <td className={`${td} whitespace-nowrap`}>{num(r.length_mm, "mm")}</td>
              <td className={`${td} whitespace-nowrap`}>{num(r.width_mm, "mm")}</td>
              <td className={`${td} whitespace-nowrap`}>{num(r.thickness_mm, "mm")}</td>
              <td className={`${td} whitespace-nowrap`}>{num(r.weight_kg, "kg")}</td>
              <td className={td}><Missing items={qMap.get(r.variant_id as string)} /></td>
            </tr>))}</tbody>
        </TableShell>
      )}
      <Pagination page={page} total={count ?? 0} params={{ q, estado, incompletos: incomplete ? "1" : "" }} />
    </div>
  );
}
