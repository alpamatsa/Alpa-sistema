"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { login, type LoginState } from "@/modules/auth/actions";

export default function LoginPage() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, { error: null });
  const [show, setShow] = useState(false);

  // Los enlaces de invitación o de recuperar contraseña llegan acá con la sesión en el "#" de la dirección: se derivan a elegir la contraseña.
  useEffect(() => {
    const h = window.location.hash;
    if (/access_token=|type=(invite|recovery|signup)/.test(h)) window.location.replace(`/nueva-clave${h}`);
  }, []);

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      {/* Panel de marca: tablones de deck que entran uno a uno */}
      <section className="login-brand relative flex min-h-[15rem] flex-col justify-between overflow-hidden p-8 text-white lg:min-h-dvh lg:p-14">
        <div className="login-slats" aria-hidden>{Array.from({ length: 14 }, (_, i) => <span key={i} style={{ animationDelay: `${i * 70}ms` }} />)}</div>
        <div className="relative z-10 flex items-center gap-3 login-rise" style={{ animationDelay: ".1s" }}>
          <img src="/logo-alpa.png" alt="ALPA" width={48} height={42} className="h-11 w-auto brightness-0 invert" />
        </div>
        <div className="relative z-10 max-w-md space-y-3 login-rise" style={{ animationDelay: ".35s" }}>
          <h1 className="text-3xl font-semibold leading-tight tracking-tight lg:text-5xl">Todo ALPA, en un solo lugar.</h1>
          <p className="text-base text-white/80 lg:text-lg">Ventas, obras, compras, stock y logística con los datos al día.</p>
        </div>
      </section>

      <section className="relative grid place-items-center p-6 lg:p-14">
        <form action={action} className="login-rise w-full max-w-sm space-y-6" style={{ animationDelay: ".25s" }}>
          <div className="space-y-1.5">
            <h2 className="text-2xl font-semibold tracking-tight">Ingresar</h2>
            <p className="text-sm text-muted">Usá tu cuenta de ALPA para continuar.</p>
          </div>

          <label className="block space-y-1.5 text-sm font-medium">
            Email
            <input name="email" type="email" autoComplete="email" required autoFocus className="field w-full text-base font-normal" />
          </label>

          <label className="block space-y-1.5 text-sm font-medium">
            Contraseña
            <span className="relative block">
              <input name="password" type={show ? "text" : "password"} autoComplete="current-password" required className="field w-full pr-20 text-base font-normal" />
              <button type="button" onClick={() => setShow((v) => !v)} aria-pressed={show} className="absolute inset-y-0 right-3 text-sm font-normal text-brand-fg hover:underline">{show ? "Ocultar" : "Mostrar"}</button>
            </span>
          </label>

          {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}

          <button type="submit" disabled={pending} className="btn-primary w-full py-3 text-base">{pending ? "Ingresando…" : "Ingresar"}</button>
          <p className="text-sm"><Link href="/recuperar" className="text-brand-fg hover:underline">Olvidé mi contraseña</Link></p>
          <p className="text-xs text-muted">¿No tenés cuenta? Pedile el acceso a quien administra el sistema.</p>
        </form>
      </section>
    </main>
  );
}
