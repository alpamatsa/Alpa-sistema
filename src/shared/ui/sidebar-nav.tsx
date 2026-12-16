"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { NAV_GROUPS, type NavItem } from "@/shared/ui/nav";
import { Icon } from "@/shared/ui/icons";

const iconOf = (href: string) => (href === "/" ? "inicio" : href.slice(1));
const KEY = "nav-closed";

function Item({ i, active }: { i: NavItem; active: boolean }) {
  return i.ready ? (
    <Link href={i.href} title={i.label} aria-current={active ? "page" : undefined}
      className={`nav-item flex items-center gap-3 rounded-xl px-3.5 py-2 text-sm transition-colors ${active
        ? "bg-brand/15 font-semibold text-brand-fg shadow-[inset_0_1px_0_var(--glass-hl)]"
        : "font-medium text-fg/75 hover:bg-brand/[0.08] hover:text-fg"}`}>
      <Icon name={iconOf(i.href)} />
      <span className="nav-label">{i.label}</span>
    </Link>
  ) : (
    <span aria-disabled="true" title={`${i.label} (próximamente)`}
      className="nav-item flex items-center gap-3 rounded-xl px-3.5 py-2 text-sm text-muted/60">
      <Icon name={iconOf(i.href)} />
      <span className="nav-label flex flex-1 items-center justify-between">{i.label}<span className="text-[0.7rem]">Próximamente</span></span>
    </span>
  );
}

/** Menu agrupado y filtrado por permisos. Cada grupo se puede plegar (se recuerda).
 *  Con el menu minimizado solo se ven los iconos y los grupos quedan separados por una linea. */
export function SidebarNav({ permissions }: { permissions: string[] }) {
  const pathname = usePathname();
  const has = new Set(permissions);
  const [closed, setClosed] = useState<string[]>([]);
  useEffect(() => {
    try { setClosed(JSON.parse(localStorage.getItem(KEY) ?? "[]")); } catch {}
  }, []);
  function toggle(label: string) {
    setClosed((c) => {
      const next = c.includes(label) ? c.filter((x) => x !== label) : [...c, label];
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }

  return (
    <nav aria-label="Principal" className="flex flex-col gap-3">
      {NAV_GROUPS.map((g) => {
        const items = g.items.filter((i) => has.has(i.permission));
        if (items.length === 0) return null;
        const single = g.items.length === 1;
        const hasActive = items.some((i) => (i.href === "/" ? pathname === "/" : pathname.startsWith(i.href)));
        const open = single || hasActive || !closed.includes(g.label);
        return (
          <div key={g.label} className="space-y-0.5">
            {!single && (
              <>
                <button type="button" onClick={() => toggle(g.label)} aria-expanded={open}
                  className="nav-label flex w-full items-center justify-between rounded-lg px-3.5 py-1 text-xs font-medium text-muted hover:text-fg">
                  {g.label}
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                    className={`h-3.5 w-3.5 transition-transform ${open ? "" : "-rotate-90"}`} aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                </button>
                <div className="nav-sep mx-2 border-t border-line" aria-hidden="true" />
              </>
            )}
            <div className={`group-body flex-col gap-0.5 ${open ? "flex" : "hidden"}`}>
              {items.map((i) => <Item key={i.href} i={i} active={i.href === "/" ? pathname === "/" : pathname.startsWith(i.href)} />)}
            </div>
          </div>
        );
      })}
    </nav>
  );
}
