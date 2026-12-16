import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteProjectAction, updateProjectAction } from "@/modules/projects/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { EditForm } from "@/shared/ui/edit-form";
import { ProjectFields } from "@/shared/ui/project-fields";

export default async function ObraFicha({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const perms = await getMyPermissions();
  if (!perms.has("projects.read")) notFound();
  const canEdit = perms.has("projects.update");
  const supabase = await createClient();
  const { data: p } = await supabase.from("projects").select("*, project_label_links(label_id), project_boards(code,name)").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!p) notFound();
  const board = p.project_boards as unknown as { code: string; name: string };
  const [{ data: st }, { data: labels }, { data: hist }] = await Promise.all([
    supabase.from("project_stages").select("id,name").eq("board_id", p.board_id).order("sort_order"),
    supabase.from("project_labels").select("id,name").order("name"),
    supabase.from("project_stage_history").select("id,moved_at,from_stage_id,to_stage_id").eq("project_id", id).order("moved_at", { ascending: false }).limit(30),
  ]);
  const stages = (st ?? []).map((s) => [s.id as string, s.name as string] as [string, string]);
  const nameOf = new Map(stages);
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href={`/obras?tablero=${board.code}`} className="text-sm text-muted hover:underline">Obras · {board.name}</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">{p.title}</h1>
        <p className="flex flex-wrap gap-x-4 text-sm text-muted">
          {p.maps_url && <a href={p.maps_url} target="_blank" rel="noreferrer" className="text-brand-fg hover:underline">Abrir en Maps</a>}
          {p.drive_url && <a href={p.drive_url} target="_blank" rel="noreferrer" className="text-brand-fg hover:underline">Abrir carpeta</a>}
          {p.trello_url && <a href={p.trello_url} target="_blank" rel="noreferrer" className="hover:underline">Tarjeta original en Trello</a>}
          {!canEdit && <span>Tu usuario puede ver esta obra pero no editarla.</span>}
        </p>
      </header>
      <EditForm action={updateProjectAction.bind(null, id)} backHref={`/obras?tablero=${board.code}`}>
        <fieldset disabled={!canEdit} className="space-y-5">
          <ProjectFields stages={stages} labels={(labels ?? []) as { id: string; name: string }[]}
            v={{ ...p, labelIds: ((p.project_label_links ?? []) as { label_id: string }[]).map((l) => l.label_id), assignees: p.assignees ?? [] }} />
        </fieldset>
      </EditForm>
      <section className="glass space-y-2 rounded-2xl p-5">
        <h2 className="text-base font-semibold">Historial de etapas</h2>
        {(hist ?? []).length === 0 ? <p className="text-sm text-muted">Todavía no se movió de etapa desde el sistema.</p> : (
          <ul className="space-y-1 text-sm">{(hist ?? []).map((h) => (
            <li key={h.id as string} className="text-muted"><span className="text-fg">{new Date(h.moved_at as string).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" })}</span> · {h.from_stage_id ? nameOf.get(h.from_stage_id as string) ?? "—" : "—"} → {nameOf.get(h.to_stage_id as string) ?? "—"}</li>
          ))}</ul>
        )}
      </section>
      {perms.has("projects.delete") && (
        <form action={deleteProjectAction.bind(null, id)} className="glass space-y-3 rounded-2xl p-5">
          <h2 className="text-base font-semibold">Eliminar obra</h2>
          <p className="text-sm text-muted">La obra deja de aparecer en el tablero, pero queda guardada y auditada.</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="confirm" className="h-4 w-4" />Confirmo que quiero eliminar esta obra</label>
          <button type="submit" className="btn-ghost text-danger">Eliminar obra</button>
        </form>
      )}
    </div>
  );
}
