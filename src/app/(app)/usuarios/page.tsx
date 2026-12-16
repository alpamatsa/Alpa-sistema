import { notFound } from "next/navigation";
import { addSlotAction, removeSlotAction, updateSlotAction, updateUserAction } from "@/modules/users/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";

type Role = { id: string; name: string; description: string | null; is_superuser: boolean };
const inp = "field w-full text-sm font-normal";

export default async function UsuariosPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const perms = await getMyPermissions();
  if (!perms.has("users.read")) notFound();
  const canEdit = perms.has("users.update");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const [{ data: profiles }, { data: urs }, { data: roles }, { data: slots }, { data: rps }] = await Promise.all([
    supabase.from("profiles").select("id,email,full_name,is_active").order("email"),
    supabase.from("user_roles").select("user_id,role_id"),
    supabase.from("roles").select("id,name,description,is_superuser").eq("is_active", true).order("name"),
    supabase.from("staff_slots").select("*").is("deleted_at", null).order("sort_order"),
    supabase.from("role_permissions").select("role_id,permissions(code,module,description)"),
  ]);
  const roleList = (roles ?? []) as Role[];
  const roleOpts = roleList.map((r) => <option key={r.id} value={r.id}>{r.name}</option>);
  const roleOf = new Map((urs ?? []).map((u) => [u.user_id as string, u.role_id as string]));
  const emails = new Set((profiles ?? []).map((p) => String(p.email ?? "").toLowerCase()));
  const permsOf = new Map<string, { code: string; module: string }[]>();
  for (const rp of rps ?? []) {
    const pe = rp.permissions as unknown as { code: string; module: string } | null;
    if (pe) permsOf.set(rp.role_id as string, [...(permsOf.get(rp.role_id as string) ?? []), pe]);
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Usuarios y roles</h1>
        <p className="max-w-3xl text-sm text-muted">Quién entra al sistema y qué puede hacer. Cada persona tendría que tener su propio mail: si se comparte, no se sabe quién hizo cada cambio.</p>
      </header>
      {sp.ok && <p role="status" className="text-sm text-emerald-600 dark:text-emerald-400">{sp.ok}</p>}
      {sp.err && <p role="alert" className="text-sm text-danger">{sp.err}</p>}

      <section className="glass space-y-4 rounded-2xl p-5">
        <h2 className="text-base font-semibold">Usuarios con acceso</h2>
        <div className="space-y-3">
          {(profiles ?? []).map((p) => {
            const self = p.id === user?.id;
            return (
              <form key={p.id} action={updateUserAction.bind(null, p.id as string)} className="grid items-end gap-3 border-t border-line pt-3 first:border-0 first:pt-0 md:grid-cols-[1.3fr_1.3fr_1fr_auto_auto]">
                <div className="min-w-0 text-sm"><div className="text-xs text-muted">Mail</div><div className="truncate">{p.email}{self && <span className="chip ml-2">Vos</span>}</div></div>
                <label className="text-xs text-muted">Nombre<input name="full_name" defaultValue={p.full_name ?? ""} disabled={!canEdit} className={inp} /></label>
                <label className="text-xs text-muted">Rol
                  <select name="role_id" defaultValue={roleOf.get(p.id as string) ?? ""} disabled={!canEdit || self} className={inp}><option value="">Sin rol</option>{roleOpts}</select>
                </label>
                <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={Boolean(p.is_active)} disabled={!canEdit || self} className="h-4 w-4" />Activo</label>
                {canEdit && <button type="submit" className="btn-primary">Guardar</button>}
              </form>
            );
          })}
        </div>
        <p className="text-xs text-muted">Para sumar a alguien: invitalo desde Supabase (Authentication → Users → Invite user) y después asignale el rol acá. Tu propio rol y estado no se pueden cambiar desde esta pantalla.</p>
      </section>

      <section className="glass space-y-4 rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Puestos pendientes</h2>
            <p className="max-w-3xl text-xs text-muted">Lista de las personas de la empresa con su rol ya pensado. Nombre y mail se completan cuando estén confirmados; cuando el mail se invita y entra, el puesto figura como vinculado y se le asigna el rol arriba.</p>
          </div>
          {canEdit && <form action={addSlotAction}><button type="submit" className="btn-ghost">Agregar puesto</button></form>}
        </div>
        <div className="space-y-3">
          {(slots ?? []).map((s) => {
            const linked = s.email && emails.has(String(s.email).toLowerCase());
            return (
              <form key={s.id} action={updateSlotAction.bind(null, s.id as string)} className="grid gap-3 border-t border-line pt-3 first:border-0 first:pt-0 md:grid-cols-2 lg:grid-cols-4">
                <label className="text-xs text-muted">Puesto<input name="label" defaultValue={s.label} disabled={!canEdit} className={inp} /></label>
                <label className="text-xs text-muted">Nombre (a confirmar)<input name="full_name" defaultValue={s.full_name ?? ""} disabled={!canEdit} className={inp} /></label>
                <label className="text-xs text-muted">Mail (a confirmar)<input name="email" type="email" defaultValue={s.email ?? ""} disabled={!canEdit} className={inp} /></label>
                <label className="text-xs text-muted">Rol previsto
                  <select name="role_id" defaultValue={s.role_id ?? ""} disabled={!canEdit} className={inp}><option value="">A confirmar</option>{roleOpts}</select>
                </label>
                <label className="text-xs text-muted lg:col-span-2">Nota<input name="notes" defaultValue={s.notes ?? ""} disabled={!canEdit} className={inp} /></label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="shared_email" defaultChecked={s.shared_email} disabled={!canEdit} className="h-4 w-4" />Mail compartido</label>
                <div className="flex items-center justify-end gap-2">
                  <span className="chip">{linked ? "Vinculado a un usuario" : s.email ? "Falta invitarlo" : "Pendiente"}</span>
                  {canEdit && <><button type="submit" className="btn-primary">Guardar</button>
                    <button type="submit" formAction={removeSlotAction.bind(null, s.id as string)} className="btn-ghost text-danger">Quitar</button></>}
                </div>
              </form>
            );
          })}
          {(slots ?? []).length === 0 && <p className="text-sm text-muted">No hay puestos pendientes.</p>}
        </div>
      </section>

      <section className="glass space-y-3 rounded-2xl p-5">
        <h2 className="text-base font-semibold">Roles y permisos</h2>
        <p className="text-xs text-muted">Qué puede hacer cada rol. La edición de permisos por rol queda para una próxima etapa.</p>
        {roleList.map((r) => {
          const list = permsOf.get(r.id) ?? [];
          const byModule = new Map<string, string[]>();
          for (const x of list) byModule.set(x.module, [...(byModule.get(x.module) ?? []), x.code.split(".")[1] ?? x.code]);
          return (
            <details key={r.id} className="rounded-xl border border-line p-3">
              <summary className="cursor-pointer text-sm font-medium">{r.name} <span className="font-normal text-muted">· {r.is_superuser ? "acceso total" : `${list.length} permisos`}</span></summary>
              {r.description && <p className="mt-2 text-xs text-muted">{r.description}</p>}
              {!r.is_superuser && (
                <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                  {[...byModule.entries()].sort().map(([mod, acts]) => <div key={mod}><dt className="font-medium">{mod}</dt><dd className="text-muted">{acts.sort().join(", ")}</dd></div>)}
                </dl>
              )}
            </details>
          );
        })}
      </section>
    </div>
  );
}
