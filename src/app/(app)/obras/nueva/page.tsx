import Link from "next/link";
import { notFound } from "next/navigation";
import { createProjectAction } from "@/modules/projects/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { EditForm } from "@/shared/ui/edit-form";
import { cleanQuery } from "@/shared/ui/list-kit";
import { ProjectFields } from "@/shared/ui/project-fields";

export default async function NuevaObra({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  if (!(await getMyPermissions()).has("projects.create")) notFound();
  const supabase = await createClient();
  const { data: boards } = await supabase.from("project_boards").select("id,code,name").order("sort_order");
  const board = (boards ?? []).find((b) => b.code === cleanQuery(sp.tablero)) ?? (boards ?? [])[0];
  if (!board) notFound();
  const [{ data: st }, { data: labels }, { data: ppl }, { data: profs }] = await Promise.all([
    supabase.from("project_stages").select("id,name").eq("board_id", board.id).order("sort_order"),
    supabase.from("project_labels").select("id,name").order("name"),
    supabase.from("projects").select("assignees").is("deleted_at", null).limit(2000),
    supabase.from("profiles").select("full_name").eq("is_active", true),
  ]);
  const people = [...new Set([...(ppl ?? []).flatMap((r) => (r.assignees as string[]) ?? []), ...(profs ?? []).map((r) => r.full_name as string)].filter(Boolean))];
  const stages = (st ?? []).map((s) => [s.id as string, s.name as string] as [string, string]);
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <Link href={`/obras?tablero=${board.code}`} className="text-sm text-muted hover:underline">Obras · {board.name}</Link>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Nueva obra</h1>
      </header>
      <EditForm action={createProjectAction.bind(null, board.id as string)} backHref={`/obras?tablero=${board.code}`} submitLabel="Crear obra">
        <ProjectFields v={{ stage_id: stages[0]?.[0] }} stages={stages} labels={(labels ?? []) as { id: string; name: string }[]} people={people} />
      </EditForm>
    </div>
  );
}
