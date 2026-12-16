import Link from "next/link";

export const PAGE_SIZE = 50;

/** Texto de busqueda seguro para filtros de PostgREST (saca los caracteres con significado especial). */
export function cleanQuery(raw: string | string[] | undefined): string {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return (v ?? "").replace(/[,()%*\\]/g, " ").trim().slice(0, 80);
}

export function pageFrom(raw: string | string[] | undefined): number {
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

export function ListHeader({ title, subtitle, total }: { title: string; subtitle: string; total: number | null }) {
  return (
    <header className="space-y-1">
      <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">
        {title}
        {total !== null && <span className="chip ml-3 align-middle text-sm font-medium text-brand-fg">{total.toLocaleString("es-AR")}</span>}
      </h1>
      <p className="max-w-3xl text-sm text-muted">{subtitle}</p>
    </header>
  );
}

export function SearchBox({ q, placeholder, extra }: { q: string; placeholder: string; extra?: React.ReactNode }) {
  return (
    <form method="get" className="flex flex-wrap items-center gap-2.5">
      <input name="q" defaultValue={q} placeholder={placeholder} aria-label="Buscar"
        className="field w-full max-w-sm" />
      {extra}
      <button type="submit" className="btn-primary">Buscar</button>
      {q && <Link href="?" className="text-sm text-brand-fg underline">Limpiar</Link>}
    </form>
  );
}

/** Etiquetas de datos faltantes: "a confirmar". */
export function Missing({ items }: { items: string[] | null | undefined }) {
  if (!items || items.length === 0) return <span className="text-xs text-brand-fg">Completo</span>;
  return (
    <span className="flex flex-wrap gap-1" title="Datos a confirmar">
      {items.map((m) => (
        <span key={m} className="chip">{m}</span>
      ))}
    </span>
  );
}

export function Pagination({ page, total, params }: { page: number; total: number; params: Record<string, string> }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (p: number) => {
    const sp = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
    sp.set("page", String(p));
    return `?${sp.toString()}`;
  };
  return (
    <nav aria-label="Paginación" className="flex items-center justify-between text-sm">
      <span className="text-muted">Página {page} de {pages}</span>
      <span className="flex gap-2">
        {page > 1 && <Link href={href(page - 1)} className="btn-ghost py-1.5">Anterior</Link>}
        {page < pages && <Link href={href(page + 1)} className="btn-ghost py-1.5">Siguiente</Link>}
      </span>
    </nav>
  );
}

export function TableShell({ children, id }: { children: React.ReactNode; id?: string }) {
  return <div className="glass overflow-x-auto rounded-2xl"><table id={id} className="w-full min-w-[40rem] text-left text-sm [&_tbody_tr]:transition-colors [&_tbody_tr:hover]:bg-brand/[0.06]">{children}</table></div>;
}
export const th = "px-4 py-3 text-xs font-medium text-muted";
export const td = "px-4 py-3 align-top";

export function ErrorBox({ message }: { message: string }) {
  return <div role="alert" className="glass rounded-2xl border-danger/40 p-4 text-sm text-danger">No se pudieron leer los datos: {message}</div>;
}
