import { logout } from "@/modules/auth/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { SidebarNav } from "@/shared/ui/sidebar-nav";
import { ThemeToggle } from "@/shared/ui/theme-toggle";

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-3.5">
      <span className="brand-gradient h-6 w-1.5 rounded-full" aria-hidden />
      <span className="text-xl font-bold tracking-tight">ALPA</span>
    </div>
  );
}

function SidebarFooter() {
  return (
    <div className="flex flex-col gap-1 border-t border-line pt-3">
      <ThemeToggle />
      <form action={logout}>
        <button type="submit"
          className="w-full rounded-xl px-3.5 py-2 text-left text-sm text-fg/70 transition-colors hover:bg-brand/[0.08] hover:text-fg">
          Cerrar sesión
        </button>
      </form>
    </div>
  );
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const permissions = [...(await getMyPermissions())];

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr] lg:gap-2">
      {/* Escritorio: panel de vidrio flotante */}
      <aside className="glass sticky top-3 m-3 hidden h-[calc(100dvh-1.5rem)] flex-col justify-between rounded-3xl p-4 lg:flex">
        <div className="space-y-7 overflow-y-auto"><div className="pt-2"><Brand /></div><SidebarNav permissions={permissions} /></div>
        <SidebarFooter />
      </aside>

      {/* Celular y tablet: menu desplegable sin JavaScript */}
      <details className="group glass m-3 rounded-2xl p-4 lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between">
          <Brand />
          <span className="text-sm text-muted group-open:hidden">Menú</span>
          <span className="hidden text-sm text-muted group-open:inline">Cerrar menú</span>
        </summary>
        <div className="mt-4 space-y-4"><SidebarNav permissions={permissions} /><SidebarFooter /></div>
      </details>

      <main className="min-w-0 px-5 py-6 lg:px-8 lg:py-10"><div className="mx-auto max-w-7xl">{children}</div></main>
    </div>
  );
}
