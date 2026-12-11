import { createClient } from "@/shared/lib/supabase/server";
import { getMyPermissions } from "@/shared/lib/permissions";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const [{ data: profile }, { data: roles }, permissions] = await Promise.all([
    supabase.from("profiles").select("full_name,email").eq("id", user!.id).maybeSingle(),
    supabase.from("user_roles").select("roles(name)").eq("user_id", user!.id),
    getMyPermissions(),
  ]);

  const roleNames = (roles ?? []).flatMap((r) => {
    const role = r.roles as { name: string } | { name: string }[] | null;
    return Array.isArray(role) ? role.map((x) => x.name) : role ? [role.name] : [];
  });
  const name = profile?.full_name || profile?.email || "";

  return (
    <div className="max-w-3xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Hola{name ? `, ${name}` : ""}</h1>
        <p className="mt-1 text-muted">
          {roleNames.length ? `Tu rol: ${roleNames.join(", ")}.` : "Todavía no tenés un rol asignado."}
        </p>
      </header>

      {permissions.size === 0 ? (
        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="font-medium">Sin permisos asignados</h2>
          <p className="mt-1 text-sm text-muted">
            Pedile a Administración general que te asigne un rol para ver el contenido.
          </p>
        </section>
      ) : (
        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="font-medium">Todavía no hay datos cargados</h2>
          <p className="mt-1 text-sm text-muted">
            Los indicadores de obras, ventas, compras y stock aparecen acá a medida que se
            desarrollen los módulos y se importen los datos de Contagram. Nunca se muestran números de prueba.
          </p>
          <p className="mt-3 text-sm">
            Permisos activos en tu cuenta: <strong>{permissions.size}</strong>
          </p>
        </section>
      )}
    </div>
  );
}
