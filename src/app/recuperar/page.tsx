"use client";

import Link from "next/link";
import { useState } from "react";
import { createBrowserSupabase } from "@/shared/lib/supabase/client";

export default function RecuperarPage() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending"); setError(null);
    const { error } = await createBrowserSupabase().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/nueva-clave` });
    // Mismo mensaje exista o no la cuenta, para no revelar qué emails están registrados.
    if (error && error.status !== 400) { setError("No se pudo enviar el correo. Probá de nuevo en unos minutos."); setState("idle"); return; }
    setState("sent");
  }

  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="glass w-full max-w-sm space-y-5 rounded-3xl p-8">
        <h1 className="text-2xl font-semibold tracking-tight">Recuperar contraseña</h1>
        {state === "sent" ? (
          <p role="status" className="text-sm text-muted">Si el email corresponde a una cuenta de ALPA, te llega un correo con el enlace para elegir una contraseña nueva. Revisá también spam.</p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <p className="text-sm text-muted">Ingresá tu email y te enviamos un enlace para elegir una contraseña nueva.</p>
            <label className="block space-y-1.5 text-sm font-medium">Email
              <input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="field w-full text-base font-normal" /></label>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <button type="submit" disabled={state === "sending"} className="btn-primary w-full py-3 text-base">{state === "sending" ? "Enviando…" : "Enviar enlace"}</button>
          </form>
        )}
        <Link href="/login" className="block text-sm text-brand-fg hover:underline">Volver a ingresar</Link>
      </div>
    </main>
  );
}
