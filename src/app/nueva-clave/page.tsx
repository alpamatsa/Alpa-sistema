"use client";

import { useEffect, useState } from "react";
import { createBrowserSupabase } from "@/shared/lib/supabase/client";

/** Destino de los enlaces de "recuperar contraseña" y de invitación: el navegador toma la sesión del enlace y se elige la contraseña. */
export default function NuevaClavePage() {
  const [ready, setReady] = useState<"wait" | "yes" | "no">("wait");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const sb = createBrowserSupabase();
    const { data: sub } = sb.auth.onAuthStateChange((ev, session) => { if (session && (ev === "PASSWORD_RECOVERY" || ev === "SIGNED_IN" || ev === "INITIAL_SESSION")) setReady("yes"); });
    const t = setTimeout(async () => { const { data } = await sb.auth.getSession(); setReady(data.session ? "yes" : "no"); }, 2500);
    return () => { sub.subscription.unsubscribe(); clearTimeout(t); };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 10) return setError("Usá al menos 10 caracteres.");
    if (pw !== pw2) return setError("Las contraseñas no coinciden.");
    setSaving(true); setError(null);
    const { error } = await createBrowserSupabase().auth.updateUser({ password: pw });
    if (error) { setError(error.message.includes("same") ? "Elegí una contraseña distinta de la anterior." : "No se pudo guardar la contraseña. Probá con otra más larga o pedí un enlace nuevo."); setSaving(false); return; }
    window.location.href = "/";
  }

  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="glass w-full max-w-sm space-y-5 rounded-3xl p-8">
        <h1 className="text-2xl font-semibold tracking-tight">Elegí tu contraseña</h1>
        {ready === "wait" && <p className="text-sm text-muted">Verificando el enlace…</p>}
        {ready === "no" && <p role="alert" className="text-sm text-danger">El enlace venció o ya se usó. Pedí uno nuevo desde <a href="/recuperar" className="underline">Recuperar contraseña</a>.</p>}
        {ready === "yes" && (
          <form onSubmit={submit} className="space-y-4">
            <label className="block space-y-1.5 text-sm font-medium">Contraseña nueva
              <input type="password" required autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className="field w-full text-base font-normal" /></label>
            <label className="block space-y-1.5 text-sm font-medium">Repetila
              <input type="password" required autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} className="field w-full text-base font-normal" /></label>
            <p className="text-xs text-muted">Mínimo 10 caracteres.</p>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <button type="submit" disabled={saving} className="btn-primary w-full py-3 text-base">{saving ? "Guardando…" : "Guardar y entrar"}</button>
          </form>
        )}
      </div>
    </main>
  );
}
