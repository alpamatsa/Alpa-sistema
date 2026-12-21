import Link from "next/link";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { cleanQuery } from "@/shared/ui/list-kit";
import { Kanban, type KCard, type KStage } from "@/shared/ui/kanban";

type Row = { id: string; title: string; stage_id: string; position: number; due_at: string | null; address: string | null; assignees: string[]; last_activity_at: string | null; project_label_links: { project_labels: { name: string; color: string } | null }[] };

export default async function ObrasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const perms = await getMyPermissions();
  const supabase = await createClient();
  const { data: boards } = await supabase.from("project_boards").select("id,code,name").order("sort_order");
  const board = (boards ?? []).find((b) => b.code === cleanQuery(sp.tablero)) ?? (boards ?? []).find((b) => b.code === "colocaciones") ?? (boards ?? [])[0];
  const q = cleanQuery(sp.q), etq = cleanQuery(sp.etq), resp = cleanQuery(sp.resp), showAll = cleanQuery(sp.fin) === "1";
  if (!board) return <p className="text-sm text-muted">No hay tableros configurados.</p>;

  const [{ data: st }, { data: labels }, { data: rows, error }] = await Promise.all([
    supabase.from("project_stages").select("id,name,is_done").eq("board_id", board.id).order("sort_order"),
    supabase.from("project_labels").select("name").order("name"),
    supabase.from("projects").select("id,title,stage_id,position,due_at,address,assignees,last_activity_at,project_label_links(project_labels(name,color))").eq("board_id", board.id).is("deleted_at", null).limit(2000),
  ]);
  let list = (rows ?? []) as unknown as Row[];
  // Resumen del tablero: se cuenta cuántas tarjetas hay en cada grupo de etapas (antes de filtrar).
  const stageName = new Map((st ?? []).map((s) => [s.id as string, s.name as string]));
  const count = (names: string[]) => list.filter((r) => names.includes(stageName.get(r.stage_id) ?? "")).length;
  const GROUPS: Record<string, { label: string; hint: string; stages: string[] }[]> = {
    colocaciones: [
      { label: "Obras en curso", hint: "Colocación en curso", stages: ["Colocación en curso"] },
      { label: "Obras por hacer", hint: "Vendidas, aún sin empezar", stages: ["Venta concretada", "Documentación", "Producción taller", "Coordinar colocación", "Colocación coordinada"] },
      { label: "Visitas y presupuestos", hint: "En seguimiento, sin venta", stages: ["Coordinar visita", "Visita concretada"] },
      { label: "Postventa", hint: "Arreglos pendientes", stages: ["Postventa / arreglo"] },
      { label: "Terminadas", hint: "Colocadas y finalizadas", stages: ["Coordinar producción fotos", "Producción en curso", "Finalizado"] },
    ],
    envios: [
      { label: "Envíos por coordinar", hint: "Vendidos, sin fecha", stages: ["Venta concretada", "Coordinar envío"] },
      { label: "Envíos coordinados", hint: "Con fecha, por salir", stages: ["Envío coordinado"] },
      { label: "Entregados", hint: "Finalizados", stages: ["Finalizado"] },
    ],
  };
  const summary = (GROUPS[board.code as string] ?? []).map((g) => ({ ...g, n: count(g.stages) }));
  const people = [...new Set(list.flatMap((r) => r.assignees))].sort((a, b) => a.localeCompare(b, "es"));
  if (q) list = list.filter((r) => `${r.title} ${r.address ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  if (etq) list = list.filter((r) => r.project_label_links.some((l) => l.project_labels?.name === etq));
  if (resp) list = list.filter((r) => r.assignees.includes(resp));

  // Finalizado acumula cientos de tarjetas: se muestran las 20 más recientes salvo que se pida ver todas
  const stages: KStage[] = (st ?? []).map((s) => ({ id: s.id as string, name: s.name as string, done: Boolean(s.is_done) }));
  const hide = new Set<string>();
  const cards: KCard[] = [];
  for (const s of stages) {
    let col = list.filter((r) => r.stage_id === s.id);
    if (s.done && !showAll && col.length > 20) {
      col = col.sort((a, b) => String(b.last_activity_at ?? "").localeCompare(String(a.last_activity_at ?? ""))).slice(0, 20);
      s.hiddenCount = list.filter((r) => r.stage_id === s.id).length - 20;
      hide.add(s.id);
    }
    for (const r of col) cards.push({ id: r.id, title: r.title, stageId: r.stage_id, position: Number(r.position), dueAt: r.due_at, address: r.address, assignees: r.assignees,
      labels: r.project_label_links.map((l) => l.project_labels).filter((l): l is { name: string; color: string } => !!l) });
  }
  const active = Boolean(q || etq || resp);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <header className="space-y-1">
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Obras</h1>
          <p className="max-w-3xl text-sm text-muted">Arrastrá una tarjeta a otra etapa para moverla; el cambio queda registrado. Tocá el nombre para ver o editar la obra.</p>
        </header>
        <Link href={`/obras/vista/calendario?tablero=${board.code}`} className="btn-ghost">Calendario</Link>
        {perms.has("projects.create") && <Link href={`/obras/vista/nueva?tablero=${board.code}`} className="btn-primary">Nueva obra</Link>}
      </div>

      {summary.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {summary.map((g) => (
            <div key={g.label} className="glass rounded-2xl px-4 py-3.5" title={g.stages.join(" · ")}>
              <div className="text-xs text-muted">{g.label}</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-brand-fg">{g.n}</div>
              <div className="mt-0.5 text-xs text-muted">{g.hint}</div>
            </div>))}
        </div>
      )}

      <nav aria-label="Tableros" className="flex flex-wrap gap-1.5">
        {(boards ?? []).map((b) => <Link key={b.id} href={`/obras?tablero=${b.code}`} aria-current={b.id === board.id ? "page" : undefined} className={b.id === board.id ? "btn-primary !px-3 !py-1.5 text-sm" : "btn-ghost !px-3 !py-1.5 text-sm"}>{b.name}</Link>)}
      </nav>

      <form method="get" className="glass flex flex-wrap items-end gap-3 rounded-2xl p-4">
        <input type="hidden" name="tablero" value={board.code} />
        <label className="space-y-1 text-xs font-medium text-muted">Buscar<input name="q" defaultValue={q} placeholder="Cliente o dirección" className="field block w-56 text-sm font-normal text-fg" /></label>
        <label className="space-y-1 text-xs font-medium text-muted">Tipo de trabajo
          <select name="etq" defaultValue={etq} className="field block w-44 text-sm font-normal text-fg"><option value="">Todos</option>{(labels ?? []).map((l) => <option key={l.name as string}>{l.name as string}</option>)}</select>
        </label>
        <label className="space-y-1 text-xs font-medium text-muted">Responsable
          <select name="resp" defaultValue={resp} className="field block w-44 text-sm font-normal text-fg"><option value="">Todos</option>{people.map((p) => <option key={p}>{p}</option>)}</select>
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="fin" value="1" defaultChecked={showAll} className="h-4 w-4" />Ver todas las finalizadas</label>
        <button type="submit" className="btn-primary">Filtrar</button>
        {(active || showAll) && <Link href={`/obras?tablero=${board.code}`} className="btn-ghost">Limpiar</Link>}
      </form>

      {error ? <p role="alert" className="text-sm text-danger">No se pudieron cargar las obras.</p> : <Kanban key={`${board.id}-${q}-${etq}-${resp}-${showAll}`} stages={stages} cards={cards} canMove={perms.has("projects.update")} />}
    </div>
  );
}
