import { listParties } from "@/shared/lib/party-list";
import { ErrorBox, ListHeader, Missing, Pagination, SearchBox, TableShell, cleanQuery, pageFrom, td, th } from "@/shared/ui/list-kit";

type SP = Record<string, string | string[] | undefined>;
const IVA: Record<string, string> = {
  responsable_inscripto: "Resp. Inscripto", monotributo: "Monotributo", exento: "Exento",
  consumidor_final: "Cons. Final", no_alcanzado: "No alcanzado",
};
const fmtCuit = (c: string | null) => (c ? `${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}` : "—");

export async function PartyPage({ kind, searchParams }: { kind: "customer" | "supplier"; searchParams: SP }) {
  const q = cleanQuery(searchParams.q);
  const page = pageFrom(searchParams.page);
  const incomplete = searchParams.incompletos === "1";
  const { rows, total, error } = await listParties(kind, q, page, incomplete);
  const isSup = kind === "supplier";

  return (
    <div className="space-y-5">
      <ListHeader title={isSup ? "Proveedores" : "Clientes"} total={error ? null : total}
        subtitle={`Vista de solo lectura de los datos importados de Contagram. "A confirmar" marca lo que todavía falta completar${isSup ? "" : " (en clientes es normal: el archivo de origen casi no trae CUIT, email ni teléfono)"}.`} />
      <SearchBox q={q} placeholder={isSup ? "Buscar proveedor…" : "Buscar cliente…"}
        extra={<label className="flex items-center gap-1.5 text-sm"><input type="checkbox" name="incompletos" value="1" defaultChecked={incomplete} /> Solo con datos a confirmar</label>} />
      {error ? <ErrorBox message={error} /> : rows.length === 0 ? (
        <p className="text-sm text-muted">No hay resultados.</p>
      ) : (
        <TableShell>
          <thead><tr className="border-b border-line">
            <th className={th}>Código</th><th className={th}>Nombre</th><th className={th}>CUIT</th><th className={th}>IVA</th>
            {isSup && <th className={th}>Rubros</th>}<th className={th}>Contactos</th><th className={th}>A confirmar</th>
          </tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.party_id} className="border-b border-line last:border-0">
              <td className={`${td} whitespace-nowrap font-mono text-xs`}>{r.code ?? "—"}</td>
              <td className={td}>{r.name}{r.party_type === "company" && <span className="ml-2 text-xs text-muted">empresa</span>}</td>
              <td className={`${td} whitespace-nowrap`}>{fmtCuit(r.cuit)}</td>
              <td className={td}>{r.vat_condition ? IVA[r.vat_condition] ?? r.vat_condition : "—"}</td>
              {isSup && <td className={td}>{r.rubros.length ? r.rubros.join(", ") : r.category ?? "—"}</td>}
              <td className={td}>{r.contacts}</td>
              <td className={td}><Missing items={r.missing} /></td>
            </tr>))}</tbody>
        </TableShell>
      )}
      <Pagination page={page} total={total} params={{ q, incompletos: incomplete ? "1" : "" }} />
    </div>
  );
}
