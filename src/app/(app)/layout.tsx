import { logout } from "@/modules/auth/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { SidebarNav } from "@/shared/ui/sidebar-nav";
import { ThemeToggle } from "@/shared/ui/theme-toggle";

function Brand() {
  return (
    <div className="px-3">
      <span className="text-xl font-bold tracking-tight text-white">ALPA</span>
      <div className="brand-gradient mt-1.5 h-0.5 w-10 rounded-full" />
    </div>
  );
}

function SidebarFooter() {
  return (
    <div className="flex flex-col gap-0.5">
      <ThemeToggle />
      <form action={logout}>
        <button type="submit"
          className="w-full rounded-md px-3 py-1.5 text-left text-sm text-white/70 hover:bg-white/10 hover:text-white">
          Cerrar sesión
        </button>
      </form>
    </div>
  );
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const permissions = await getMyPermissions();

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      {/* Escritorio */}
      <aside className="sticky top-0 hidden h-dvh flex-col justify-between bg-sidebar p-4 lg:flex">
        <div className="space-y-6"><Brand /><SidebarNav permissions={permissions} /></div>
        <SidebarFooter />
      </aside>

      {/* Celular y tablet: menu desplegable sin JavaScript */}
      <details className="group bg-sidebar p-4 lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between">
          <Brand />
          <span className="text-sm text-white/70 group-open:hidden">Menú</span>
          <span className="hidden text-sm text-white/70 group-open:inline">Cerrar menú</span>
        </summary>
        <div className="mt-4 space-y-4"><SidebarNav permissions={permissions} /><SidebarFooter /></div>
      </details>

      <main className="min-w-0 p-6 lg:p-10">{children}</main>
    </div>
  );
}
