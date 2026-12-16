import Link from "next/link";
import { notFound } from "next/navigation";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { cleanQuery } from "@/shared/ui/list-kit";

const TZ = "America/Argentina/Buenos_Aires";
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);

export default async function CalendarioObras({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  if (!(await getMyPermissions()).has("projects.read")) notFound();
  const supabase = await createClient();
  const { data: boards } = await supabase.from("project_boards").select("id,code,name").order("sort_order");
  const board = (boards ?? []).find((b) => b.code === cleanQuery(sp.tablero)) ?? (boards ?? []).find((b) => b.code === "colocaciones") ?? (boards ?? [])[0];
  if (!board) notFound();
  const today = dayKey(new Date());
  const m = /^(\d{4})-(\d{2})$/.exec(cleanQuery(sp.mes) ?? "");
  const year = m ? Number(m[1]) : Number(today.slice(0, 4));
  const month = m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? Number(m[2]) : Number(today.slice(5, 7));
  const pad = (n: number) => String(n).padStart(2, "0");
  const first = new Date(Date.UTC(year, month - 1, 1));
  const daysIn = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7; // lunes primero
  const from = new Date(Date.UTC(year, month - 1, 1, 3) - 86400000).toISOString();
  const to = new Date(Date.UTC(year, month, 1, 3) + 86400000).toISOString();
  const { data: rows } = await supabase.from("projects").select("id,title,due_at,project_stages(is_done)").eq("board_id", board.id).is("deleted_at", null).gte("due_at", from).lte("due_at", to).order("due_at").limit(1000);
  const byDay = new Map<string, { id: string; title: string; done: boolean }[]>();
  for (const r of rows ?? []) {
    const k = dayKey(new Date(r.due_at as string));
    const arr = byDay.get(k) ?? [];
    arr.push({ id: r.id as string, title: r.title as string, done: !!(r.project_stages as unknown as { is_done: boolean } | null)?.is_done });
    byDay.set(k, arr);
  }
  const prev = month === 1 ? `${year - 1}-12` : `${year}-${pad(month - 1)}`;
  const next = month === 12 ? `${year + 1}-01` : `${year}-${pad(month + 1)}`;
  const cells = Array.from({ length: Math.ceil((offset + daysIn) / 7) * 7 }, (_, i) => i - offset + 1);
  const href = (mes: string) => `/obras/vista/calendario?tablero=${board.code}&mes=${mes}`;
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <Link href={`/obras?tablero=${board.code}`} className="text-sm text-muted hover:underline">Obras · {board.name}</Link>
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Calendario de {MONTHS[month - 1]} {year}</h1>
          <p className="text-sm text-muted">Se muestran las obras con fecha límite cargada.</p>
        </div>
        <div className="flex gap-2">
          <Link href={href(prev)} className="btn-ghost">Mes anterior</Link>
          <Link href={href(today.slice(0, 7))} className="btn-ghost">Hoy</Link>
          <Link href={href(next)} className="btn-ghost">Mes siguiente</Link>
        </div>
      </header>
      <nav className="flex flex-wrap gap-2" aria-label="Tableros">
        {(boards ?? []).map((b) => <Link key={b.id} href={`/obras/vista/calendario?tablero=${b.code}&mes=${year}-${pad(month)}`} aria-current={b.id === board.id ? "page" : undefined} className={b.id === board.id ? "btn-primary !px-3 !py-1.5 text-sm" : "btn-ghost !px-3 !py-1.5 text-sm"}>{b.name}</Link>)}
      </nav>
      <div className="overflow-x-auto">
        <div className="grid min-w-[44rem] grid-cols-7 gap-1.5">
          {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => <div key={d} className="px-2 text-xs font-medium text-muted">{d}</div>)}
          {cells.map((d, i) => {
            if (d < 1 || d > daysIn) return <div key={i} className="min-h-24 rounded-xl bg-line/20" />;
            const key = `${year}-${pad(month)}-${pad(d)}`;
            const items = byDay.get(key) ?? [];
            return (
              <div key={i} className={`min-h-24 space-y-1 rounded-xl border p-1.5 ${key === today ? "border-brand" : "border-line"}`}>
                <div className={`text-xs ${key === today ? "font-semibold text-brand-fg" : "text-muted"}`}>{d}</div>
                {items.map((o) => <Link key={o.id} href={`/obras/${o.id}`} title={o.title} className={`block truncate rounded-md px-1.5 py-0.5 text-xs ${o.done ? "bg-line/50 text-muted line-through" : "bg-brand/15 text-brand-fg hover:bg-brand/25"}`}>{o.title}</Link>)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
