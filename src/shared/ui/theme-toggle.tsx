"use client";

export function ThemeToggle() {
  function toggle() {
    const dark = document.documentElement.classList.toggle("dark");
    try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch {}
  }
  return (
    <button type="button" onClick={toggle}
      className="w-full rounded-xl px-3.5 py-2 text-left text-sm text-fg/70 transition-colors hover:bg-brand/[0.08] hover:text-fg">
      Cambiar tema
    </button>
  );
}
