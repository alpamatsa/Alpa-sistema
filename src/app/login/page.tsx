"use client";

import { useActionState } from "react";
import { login, type LoginState } from "@/modules/auth/actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, { error: null });

  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="glass w-full max-w-sm overflow-hidden rounded-3xl">
        <div className="brand-gradient h-1.5" aria-hidden />
        <form action={action} className="space-y-5 p-8">
          <div>
            <div className="flex items-center gap-3">
              <img src="/logo-alpa.png" alt="" width={40} height={37} className="h-10 w-auto dark:invert" />
              <span className="text-3xl font-bold tracking-tight">ALPA</span>
            </div>
            <p className="mt-2 text-sm text-muted">Ingresá con tu cuenta para ver ventas, obras, compras y stock.</p>
          </div>

          <label className="block space-y-1.5 text-sm font-medium">
            Email
            <input name="email" type="email" autoComplete="email" required className="field w-full text-base font-normal" />
          </label>

          <label className="block space-y-1.5 text-sm font-medium">
            Contraseña
            <input name="password" type="password" autoComplete="current-password" required className="field w-full text-base font-normal" />
          </label>

          {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}

          <button type="submit" disabled={pending} className="btn-primary w-full py-3 text-base">
            {pending ? "Ingresando…" : "Ingresar"}
          </button>
        </form>
      </div>
    </main>
  );
}
