"use client";

export function ThemeToggle() {
  function toggle() {
    const dark = document.documentElement.classList.toggle("dark");
    try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch {}
  }
  return (
    <button type="button" onClick={toggle}
      className="rounded-md px-3 py-1.5 text-sm text-white/70 hover:bg-white/10 hover:text-white">
      Cambiar tema
    </button>
  );
}
