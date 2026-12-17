import Link from "next/link";
import { notFound } from "next/navigation";
import { addChecklistAction, addCommentAction, addItemAction, addLinkAction, copyToBoardAction, deleteProjectAction, removeChecklistAction, removeItemAction, removeLinkAction, toggleItemAction, updateProjectAction } from "@/modules/projects/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { EditForm } from "@/shared/ui/edit-form";
import { LabelChip } from "@/shared/ui/project-chips";
import { ProjectFields } from "@/shared/ui/project-fields";

type Item = { id: string; text: string; done: boolean; sort_order: number };
type Checklist = { id: string; title: string; sort_order: number; project_checklist_items: Item[] };
const when = (iso: string) => new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" });
const section = "glass space-y-3 rounded-2xl p-5";
const small = "field text-sm font-normal";

export async function ObraDetail({ id, err }: { id: string; err?: string }) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("projects.read")) notFound();
  const canEdit = perms.has("projects.update");
  const supabase = await createClient();
  const { data: p } = await supabase.from("projects").select("*, project_label_links(label_id), project_boards(code,name)").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!p) notFound();
  const board = p.project_boards as unknown as { code: string; name: string };
  const [{ data: st }, { data: labels }, { data: hist }, { data: cls }, { data: cms }, { data: lks }, { data: boards }, { data: sale }, { data: quote }, { data: cust }, { data: ppl }, { data: profs }, { data: slots }, { data: origin }] = await Promise.all([
    supabase.from("project_stages").select("id,name").eq("board_id", p.board_id).order("sort_order"),
    supabase.from("project_labels").select("id,name,color").order("name"),
    supabase.from("project_stage_history").select("id,moved_at,from_stage_id,to_stage_id").eq("project_id", id).order("moved_at", { ascending: false }).limit(30),
    supabase.from("project_checklists").select("id,title,sort_order,project_checklist_items(id,text,done,sort_order)").eq("project_id", id).order("sort_order"),
    supabase.from("project_comments").select("id,body,created_by_name,created_at").eq("project_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("project_links").select("id,name,url").eq("project_id", id).order("created_at"),
    supabase.from("project_boards").select("code,name").order("sort_order"),
    p.sale_id && perms.has("sales.read") ? supabase.from("sales").select("id,number").eq("id", p.sale_id).maybeSingle() : Promise.resolve({ data: null }),
    p.quote_id && perms.has("quotes.read") ? supabase.from("quotes").select("id,number").eq("id", p.quote_id).maybeSingle() : Promise.resolve({ data: null }),
    p.customer_id && perms.has("customers.read") ? supabase.from("parties").select("id,name").eq("id", p.customer_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("projects").select("assignees").is("deleted_at", null).limit(2000),
    supabase.from("profiles").select("full_name").eq("is_active", true),
    perms.has("users.read") ? supabase.from("staff_slots").select("full_name").is("deleted_at", null) : Promise.resolve({ data: [] }),
    p.origin_project_id ? supabase.from("projects").select("id,title,project_boards(name)").eq("id", p.origin_project_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const stages = (st ?? []).map((s) => [s.id as string, s.name as string] as [string, string]);
  const nameOf = new Map(stages);
  const people = [...new Set([...(ppl ?? []).flatMap((r) => (r.assignees as string[]) ?? []), ...(profs ?? []).map((r) => r.full_name as string), ...(slots ?? []).map((r) => r.full_name as string)].filter(Boolean))];
  const checklists = ((cls ?? []) as unknown as Checklist[]).map((c) => ({ ...c, items: [...c.project_checklist_items].sort((a, b) => a.sort_order - b.sort_order) }));
  const currentLabels = ((p.project_label_links ?? []) as { label_id: string }[]).map((l) => l.label_id);
  const allBoards = boards ?? [];
  const bi = allBoards.findIndex((b) => b.code === board.code);
  const prevBoard = bi > 0 ? allBoards[bi - 1] : null;
  const nextBoard = bi >= 0 && bi < allBoards.length - 1 ? allBoards[bi + 1] : null;
  const originBoard = origin ? (origin.project_boards as unknown as { name: string } | null)?.name : null;

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href={`/obras?tablero=${board.code}`} className="text-sm text-muted hover:underline">Obras · {board.name}</Link>
          {perms.has("projects.create") && (prevBoard || nextBoard) && (
            <div className="flex flex-wrap gap-2">
              {prevBoard && <form action={copyToBoardAction.bind(null, id, prevBoard.code as string)}><button type="submit" className="btn-ghost py-1.5" title="Crea la obra en ese tablero con los mismos datos; la original queda donde está">← Pasar a {prevBoard.name as string}</button></form>}
              {nextBoard && <form action={copyToBoardAction.bind(null, id, nextBoard.code as string)}><button type="submit" className="btn-ghost py-1.5" title="Crea la obra en ese tablero con los mismos datos; la original queda donde está">Pasar a {nextBoard.name as string} →</button></form>}
            </div>
          )}
        </div>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">{p.title}</h1>
        <div className="flex flex-wrap gap-1">{(labels ?? []).filter((l) => currentLabels.includes(l.id as string)).map((l) => <LabelChip key={l.id as string} name={l.name as string} color={l.color as string} />)}</div>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          {p.maps_url && <a href={p.maps_url} target="_blank" rel="noreferrer" className="text-brand-fg hover:underline">Abrir en Maps</a>}
          {p.drive_url && <a href={p.drive_url} target="_blank" rel="noreferrer" className="text-brand-fg hover:underline">Abrir carpeta</a>}
          {p.trello_url && <a href={p.trello_url} target="_blank" rel="noreferrer" className="hover:underline">Tarjeta original en Trello</a>}
          {cust && <Link href={`/clientes/${cust.id}`} className="text-brand-fg hover:underline">Cliente: {cust.name}</Link>}
          {quote && <Link href={`/presupuestos/${quote.id}`} className="text-brand-fg hover:underline">Presupuesto {String(quote.number)}</Link>}
          {sale && <Link href={`/ventas/${sale.id}`} className="text-brand-fg hover:underline">Venta {String(sale.number)}</Link>}
          {sale && <a href={`/ventas/${sale.id}/pdf`} target="_blank" rel="noreferrer" className="text-brand-fg hover:underline">Detalle de venta (PDF)</a>}
          {origin && <Link href={`/obras/${origin.id}`} className="text-brand-fg hover:underline">Viene de {originBoard}: {origin.title}</Link>}
          {!canEdit && <span>Tu usuario puede ver esta obra pero no editarla.</span>}
        </p>
        {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      </header>

      <EditForm action={updateProjectAction.bind(null, id)} backHref={`/obras?tablero=${board.code}`}>
        <fieldset disabled={!canEdit} className="space-y-5">
          <ProjectFields stages={stages} labels={(labels ?? []) as { id: string; name: string }[]} people={people}
            v={{ ...p, labelIds: currentLabels, assignees: p.assignees ?? [], customer_name: cust?.name ?? null, sale_id: sale?.id as string | undefined, sale_number: sale?.number as number | undefined, quote_number: quote?.number as number | undefined }} />
        </fieldset>
      </EditForm>

      <section className={section}>
        <h2 className="text-base font-semibold">Listas de tareas</h2>
        {checklists.length === 0 && <p className="text-sm text-muted">Todavía no hay listas.</p>}
        {checklists.map((c) => {
          const done = c.items.filter((i) => i.done).length;
          return (
            <div key={c.id} className="space-y-2 rounded-xl border border-line p-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium">{c.title} <span className="font-normal text-muted">· {done}/{c.items.length}</span></h3>
                {canEdit && <form action={removeChecklistAction.bind(null, id, c.id)}><button type="submit" className="text-xs text-danger hover:underline">Quitar lista</button></form>}
              </div>
              <div className="h-1.5 rounded-full bg-line/60"><div className="h-1.5 rounded-full bg-brand" style={{ width: `${c.items.length ? (done / c.items.length) * 100 : 0}%` }} /></div>
              <ul className="space-y-1">
                {c.items.map((i) => (
                  <li key={i.id} className="flex items-center gap-2 text-sm">
                    <form action={toggleItemAction.bind(null, id, i.id, !i.done)}>
                      <button type="submit" disabled={!canEdit} aria-label={i.done ? "Marcar como pendiente" : "Marcar como hecha"} className={`grid h-5 w-5 place-items-center rounded border text-xs ${i.done ? "border-brand bg-brand text-white" : "border-line"}`}>{i.done ? "✓" : ""}</button>
                    </form>
                    <span className={`min-w-0 flex-1 ${i.done ? "text-muted line-through" : ""}`}>{i.text}</span>
                    {canEdit && <form action={removeItemAction.bind(null, id, i.id)}><button type="submit" aria-label="Quitar tarea" className="text-xs text-muted hover:text-danger">Quitar</button></form>}
                  </li>
                ))}
              </ul>
              {canEdit && <form action={addItemAction.bind(null, id, c.id)} className="flex gap-2"><input name="text" placeholder="Nueva tarea" className={`${small} flex-1`} /><button type="submit" className="btn-ghost">Agregar</button></form>}
            </div>
          );
        })}
        {canEdit && <form action={addChecklistAction.bind(null, id)} className="flex gap-2"><input name="title" placeholder="Nombre de la lista (ej: Materiales a enviar)" className={`${small} flex-1`} /><button type="submit" className="btn-ghost">Crear lista</button></form>}
      </section>

      <section className={section}>
        <h2 className="text-base font-semibold">Adjuntos y links</h2>
        {(lks ?? []).length === 0 && <p className="text-sm text-muted">Sumá links a planos, fotos o carpetas de Drive.</p>}
        <ul className="space-y-1 text-sm">
          {(lks ?? []).map((l) => (
            <li key={l.id as string} className="flex items-center justify-between gap-2">
              <a href={l.url as string} target="_blank" rel="noreferrer" className="min-w-0 truncate text-brand-fg hover:underline" title={l.url as string}>{l.name as string}</a>
              {canEdit && <form action={removeLinkAction.bind(null, id, l.id as string)}><button type="submit" className="text-xs text-muted hover:text-danger">Quitar</button></form>}
            </li>
          ))}
        </ul>
        {canEdit && <form action={addLinkAction.bind(null, id)} className="flex flex-wrap gap-2"><input name="name" placeholder="Nombre" className={`${small} w-44`} /><input name="url" placeholder="https://…" className={`${small} min-w-0 flex-1`} /><button type="submit" className="btn-ghost">Agregar link</button></form>}
      </section>

      <section className={section}>
        <h2 className="text-base font-semibold">Comentarios</h2>
        <form action={addCommentAction.bind(null, id)} className="space-y-2">
          <textarea name="body" rows={2} placeholder="Escribí un comentario para el equipo…" className={`${small} w-full`} />
          <button type="submit" className="btn-primary">Comentar</button>
        </form>
        <ul className="space-y-3">
          {(cms ?? []).map((c) => (
            <li key={c.id as string} className="text-sm"><span className="font-medium">{(c.created_by_name as string) || "Usuario"}</span> <span className="text-xs text-muted">{when(c.created_at as string)}</span><p className="mt-0.5 whitespace-pre-wrap">{c.body as string}</p></li>
          ))}
        </ul>
      </section>

      <section className={section}>
        <h2 className="text-base font-semibold">Historial de etapas</h2>
        {(hist ?? []).length === 0 ? <p className="text-sm text-muted">Todavía no se movió de etapa desde el sistema.</p> : (
          <ul className="space-y-1 text-sm">{(hist ?? []).map((h) => (
            <li key={h.id as string} className="text-muted"><span className="text-fg">{when(h.moved_at as string)}</span> · {h.from_stage_id ? nameOf.get(h.from_stage_id as string) ?? "—" : "—"} → {nameOf.get(h.to_stage_id as string) ?? "—"}</li>
          ))}</ul>
        )}
      </section>

      {perms.has("projects.delete") && (
        <form action={deleteProjectAction.bind(null, id)} className={section}>
          <h2 className="text-base font-semibold">Eliminar obra</h2>
          <p className="text-sm text-muted">La obra deja de aparecer en el tablero, pero queda guardada y auditada.</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirm" className="h-4 w-4" />Confirmo que quiero eliminar esta obra</label>
          <button type="submit" className="btn-ghost text-danger">Eliminar obra</button>
        </form>
      )}
    </div>
  );
}
