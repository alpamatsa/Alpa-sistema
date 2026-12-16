"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "@/shared/ui/nav";
import { Icon } from "@/shared/ui/icons";

const iconOf = (href: string) => (href === "/" ? "inicio" : href.slice(1));

/** Lista de navegacion filtrada por los permisos del usuario; marca la seccion activa.
 *  Con el menu minimizado solo se ven los iconos (el nombre queda como tooltip). */
export function SidebarNav({ permissions }: { permissions: string[] }) {
  const pathname = usePathname();
  const has = new Set(permissions);
  const items = NAV.filter((i) => has.has(i.permission));
  return (
    <nav aria-label="Principal" className="flex flex-col gap-1">
      {items.map((i) => {
        const active = i.href === "/" ? pathname === "/" : pathname.startsWith(i.href);
        return i.ready ? (
          <Link key={i.href} href={i.href} title={i.label} aria-current={active ? "page" : undefined}
            className={`nav-item flex items-center gap-3 rounded-xl px-3.5 py-2 text-sm transition-colors ${active
              ? "bg-brand/15 font-semibold text-brand-fg shadow-[inset_0_1px_0_var(--glass-hl)]"
              : "font-medium text-fg/75 hover:bg-brand/[0.08] hover:text-fg"}`}>
            <Icon name={iconOf(i.href)} />
            <span className="nav-label">{i.label}</span>
          </Link>
        ) : (
          <span key={i.href} aria-disabled="true" title={`${i.label} (próximamente)`}
            className="nav-item flex items-center gap-3 rounded-xl px-3.5 py-2 text-sm text-muted/60">
            <Icon name={iconOf(i.href)} />
            <span className="nav-label flex flex-1 items-center justify-between">{i.label}<span className="text-[0.7rem]">Próximamente</span></span>
          </span>
        );
      })}
    </nav>
  );
}
