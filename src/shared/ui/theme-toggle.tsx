"use client";

import { Icon } from "@/shared/ui/icons";

export function ThemeToggle() {
  function toggle() {
    const dark = document.documentElement.classList.toggle("dark");
    try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch {}
  }
  return (
    <button type="button" onClick={toggle} title="Cambiar tema"
      className="nav-item flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-sm text-fg/70 transition-colors hover:bg-brand/[0.08] hover:text-fg">
      <Icon name="tema" /><span className="nav-label">Cambiar tema</span>
    </button>
  );
}
