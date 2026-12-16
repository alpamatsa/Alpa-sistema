"use client";

import { useActionState } from "react";

export type FormState = { error: string | null; ok: boolean };

export function EditForm({ action, children, backHref, submitLabel = "Guardar cambios" }: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>; children: React.ReactNode; backHref: string; submitLabel?: string;
}) {
  const [state, run, pending] = useActionState(action, { error: null, ok: false });
  return (
    <form action={run} className="space-y-5">
      {children}
      {state.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
      {state.ok && !state.error && <p role="status" className="text-sm text-emerald-600 dark:text-emerald-400">Cambios guardados.</p>}
      <div className="flex justify-end gap-3">
        <a href={backHref} className="btn-ghost">Volver a la lista</a>
        <button type="submit" disabled={pending} className="btn-primary">{pending ? "Guardando…" : submitLabel}</button>
      </div>
    </form>
  );
}

const lbl = "block space-y-1.5 text-sm font-medium";
export function Field({ name, label, value, type = "text", hint, wide }: { name: string; label: string; value?: string | number | null; type?: string; hint?: string; wide?: boolean }) {
  return (
    <label className={`${lbl} ${wide ? "sm:col-span-2" : ""}`}>{label}
      <input name={name} type={type} defaultValue={value ?? ""} className="field w-full font-normal" />
      {hint && <span className="block text-xs font-normal text-muted">{hint}</span>}
    </label>
  );
}
export function Area({ name, label, value }: { name: string; label: string; value?: string | null }) {
  return <label className={`${lbl} sm:col-span-2`}>{label}<textarea name={name} rows={3} defaultValue={value ?? ""} className="field w-full font-normal" /></label>;
}
export function Pick({ name, label, value, options, empty }: { name: string; label: string; value?: string | null; options: [string, string][]; empty?: string }) {
  return (
    <label className={lbl}>{label}
      <select name={name} defaultValue={value ?? ""} className="field w-full font-normal">
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
}
export function Check({ name, label, checked }: { name: string; label: string; checked: boolean }) {
  return <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2"><input type="checkbox" name={name} defaultChecked={checked} className="h-4 w-4" />{label}</label>;
}
export function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="glass rounded-2xl p-5"><h2 className="mb-3 text-base font-semibold">{title}</h2><div className="grid gap-4 sm:grid-cols-2">{children}</div></section>;
}

export function Confirm({ name, label }: { name: string; label: string }) {
  return <label className="flex items-start gap-2 rounded-xl border border-line p-3 text-sm sm:col-span-2"><input type="checkbox" name={name} className="mt-0.5 h-4 w-4" /><span>{label}</span></label>;
}
