"use client";

import { useActionState } from "react";
import { login, type LoginState } from "@/modules/auth/actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, { error: null });

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      {/* Unico uso grande del gradiente de marca */}
      <section className="brand-gradient hidden flex-col justify-between p-12 text-white lg:flex">
        <span className="text-3xl font-bold tracking-tight">ALPA</span>
        <p className="max-w-md text-2xl font-medium leading-snug">
          Ventas, obras, compras, stock y finanzas en un solo lugar.
        </p>
      </section>

      <section className="flex items-center justify-center p-6">
        <form action={action} className="w-full max-w-sm space-y-5">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Ingresar</h1>
            <p className="mt-1 text-sm text-muted">Usá tu cuenta de ALPA.</p>
          </div>

          <label className="block space-y-1.5 text-sm font-medium">
            Email
            <input name="email" type="email" autoComplete="email" required
              className="w-full rounded-lg border border-line bg-bg px-3 py-2.5 text-base font-normal" />
          </label>

          <label className="block space-y-1.5 text-sm font-medium">
            Contraseña
            <input name="password" type="password" autoComplete="current-password" required
              className="w-full rounded-lg border border-line bg-bg px-3 py-2.5 text-base font-normal" />
          </label>

          {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}

          <button type="submit" disabled={pending}
            className="w-full rounded-lg bg-brand px-4 py-2.5 font-medium text-white hover:bg-brand/90 disabled:opacity-60">
            {pending ? "Ingresando…" : "Ingresar"}
          </button>
        </form>
      </section>
    </main>
  );
}
