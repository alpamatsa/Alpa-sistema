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
      <h1 className="text-2xl font-semibold tracking-tight">
        {title}
        {total !== null && <span className="ml-3 text-base font-normal text-muted">{total.toLocaleString("es-AR")}</span>}
      </h1>
      <p className="max-w-3xl text-sm text-muted">{subtitle}</p>
    </header>
  );
}

export function SearchBox({ q, placeholder, extra }: { q: string; placeholder: string; extra?: React.ReactNode }) {
  return (
    <form method="get" className="flex flex-wrap items-center gap-2">
      <input name="q" defaultValue={q} placeholder={placeholder} aria-label="Buscar"
        className="w-full max-w-sm rounded-md border border-line bg-bg px-3 py-2 text-sm" />
      {extra}
      <button type="submit" className="rounded-md bg-brand px-3 py-2 text-sm font-medium text-white hover:opacity-90">Buscar</button>
      {q && <Link href="?" className="text-sm text-brand-fg underline">Limpiar</Link>}
    </form>
  );
}

/** Etiquetas de datos faltantes: "a confirmar". */
export function Missing({ items }: { items: string[] | null | undefined }) {
  if (!items || items.length === 0) return <span className="text-xs text-muted">Completo</span>;
  return (
    <span className="flex flex-wrap gap-1" title="Datos a confirmar">
      {items.map((m) => (
        <span key={m} className="rounded border border-line bg-surface px-1.5 py-0.5 text-xs text-muted">{m}</span>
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
        {page > 1 && <Link href={href(page - 1)} className="rounded-md border border-line px-3 py-1.5 hover:bg-surface">Anterior</Link>}
        {page < pages && <Link href={href(page + 1)} className="rounded-md border border-line px-3 py-1.5 hover:bg-surface">Siguiente</Link>}
      </span>
    </nav>
  );
}

export function TableShell({ children }: { children: React.ReactNode }) {
  return <div className="overflow-x-auto rounded-xl border border-line bg-surface"><table className="w-full min-w-[40rem] text-left text-sm">{children}</table></div>;
}
export const th = "px-3 py-2 text-xs font-medium uppercase tracking-wide text-muted";
export const td = "px-3 py-2 align-top";

export function ErrorBox({ message }: { message: string }) {
  return <div role="alert" className="rounded-xl border border-danger/40 bg-surface p-4 text-sm text-danger">No se pudieron leer los datos: {message}</div>;
}
