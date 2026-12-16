"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Ventana encima de la pantalla actual. Se cierra con Esc, tocando afuera o con el botón. */
export function Modal({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") router.back(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [router]);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-3 backdrop-blur-sm sm:p-8" onClick={() => router.back()}>
      <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="relative w-full max-w-3xl rounded-3xl border border-line bg-raised p-5 shadow-2xl sm:p-7">
        <button type="button" onClick={() => router.back()} aria-label="Cerrar" className="btn-ghost absolute right-4 top-4 !px-3 !py-1.5 text-sm">Cerrar</button>
        {children}
      </div>
    </div>
  );
}
