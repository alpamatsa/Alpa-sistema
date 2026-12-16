import { logout } from "@/modules/auth/actions";
import { getMyPermissions } from "@/shared/lib/permissions";
import { SidebarNav } from "@/shared/ui/sidebar-nav";
import { SidebarToggle } from "@/shared/ui/sidebar-toggle";
import { Icon } from "@/shared/ui/icons";
import { ThemeToggle } from "@/shared/ui/theme-toggle";

function Brand() {
  return (
    <div className="flex items-center px-3.5">
      {/* Menu abierto: logo negro (en modo oscuro se invierte a blanco). Menu minimizado: ficha azul con el logo en blanco */}
      <img src="/logo-alpa.png" alt="ALPA" width={34} height={32} className="brand-full h-8 w-auto shrink-0 dark:invert" />
      <img src="/icon-alpa.png" alt="ALPA" width={40} height={40} className="brand-mini h-10 w-10 shrink-0 rounded-xl" />
    </div>
  );
}

function SidebarFooter() {
  return (
    <div className="flex flex-col gap-1 border-t border-line pt-3">
      <ThemeToggle />
      <form action={logout}>
        <button type="submit"
          title="Cerrar sesión"
          className="nav-item flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-sm text-fg/70 transition-colors hover:bg-brand/[0.08] hover:text-fg">
          <Icon name="salir" /><span className="nav-label">Cerrar sesión</span>
        </button>
      </form>
    </div>
  );
}

export default async function AppLayout({ children, modal }: { children: React.ReactNode; modal: React.ReactNode }) {
  const permissions = [...(await getMyPermissions())];

  return (
    <div className="app-shell min-h-dvh">
      {/* Escritorio: panel de vidrio flotante */}
      <aside className="glass sticky top-3 m-3 hidden h-[calc(100dvh-1.5rem)] flex-col rounded-3xl p-4 lg:flex">
        <div className="nav-head flex shrink-0 items-center justify-between pb-4 pt-2"><Brand /><SidebarToggle /></div>
        <div className="nav-scroll min-h-0 flex-1 py-1"><SidebarNav permissions={permissions} /></div>
        <div className="shrink-0 pt-1"><SidebarFooter /></div>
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
      {modal}
    </div>
  );
}
