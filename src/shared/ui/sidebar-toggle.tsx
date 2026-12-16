"use client";

import { Icon } from "@/shared/ui/icons";

/** Minimiza o expande el menu lateral (solo escritorio). Se recuerda entre visitas. */
export function SidebarToggle() {
  function toggle() {
    const min = document.documentElement.classList.toggle("nav-min");
    try { localStorage.setItem("nav", min ? "min" : "full"); } catch {}
  }
  return (
    <button type="button" onClick={toggle} aria-label="Minimizar o expandir el menú" title="Minimizar o expandir el menú"
      className="hidden rounded-xl p-2 text-fg/60 transition-colors hover:bg-brand/[0.08] hover:text-fg lg:block">
      <Icon name="panel" />
    </button>
  );
}
