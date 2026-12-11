import Link from "next/link";
import { NAV } from "@/shared/ui/nav";

/** Lista de navegacion filtrada por los permisos del usuario. */
export function SidebarNav({ permissions }: { permissions: Set<string> }) {
  const items = NAV.filter((i) => permissions.has(i.permission));
  return (
    <nav aria-label="Principal" className="flex flex-col gap-0.5">
      {items.map((i) =>
        i.ready ? (
          <Link key={i.href} href={i.href}
            className="rounded-md px-3 py-2 text-sm font-medium text-white hover:bg-white/10">
            {i.label}
          </Link>
        ) : (
          <span key={i.href} aria-disabled="true"
            className="flex items-center justify-between rounded-md px-3 py-2 text-sm text-white/35">
            {i.label}
            <span className="text-xs">Próximamente</span>
          </span>
        ),
      )}
    </nav>
  );
}
