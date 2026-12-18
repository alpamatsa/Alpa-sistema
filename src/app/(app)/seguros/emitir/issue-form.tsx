"use client";

import { useRef, useState } from "react";
import { issuePolicyAction, parsePolicyPdfAction } from "@/modules/seguros/actions";
import type { ParsedPolicy } from "@/modules/seguros/pdf-parse";
import { Card, EditForm, Field, Pick } from "@/shared/ui/edit-form";

export type Pending = { id: string; label: string; insurer_id: string; valid_from: string; valid_to: string; activity: string | null };
type Insurer = { id: string; name: string; code: string };
const dmy = (d: string) => d.split("-").reverse().join("/");

export function IssueForm({ pending, insurers, initial }: { pending: Pending[]; insurers: Insurer[]; initial: string }) {
  const [id, setId] = useState(initial);
  const cur = pending.find((p) => p.id === id) ?? pending[0];
  const [auto, setAuto] = useState<ParsedPolicy | null>(null);
  const [ver, setVer] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function read(file: File) {
    setBusy(true); setNote(null);
    const fd = new FormData(); fd.set("file", file);
    const r = await parsePolicyPdfAction(fd);
    setBusy(false);
    if (r.error || !r.data) { setAuto(null); setNote({ ok: false, text: r.error ?? "No se pudo leer." }); return; }
    setAuto(r.data); setVer((v) => v + 1);
    const warns: string[] = [];
    if (r.data.valid_from && r.data.valid_from !== cur.valid_from) warns.push(`el inicio del PDF (${dmy(r.data.valid_from)}) no coincide con la solicitud (${dmy(cur.valid_from)})`);
    if (r.data.valid_to && r.data.valid_to !== cur.valid_to) warns.push(`el fin del PDF (${dmy(r.data.valid_to)}) no coincide con la solicitud (${dmy(cur.valid_to)})`);
    setNote({ ok: warns.length === 0, text: `Completé los datos con lo que leí en el PDF. Revisalos antes de crear el seguro.${warns.length ? ` Ojo: ${warns.join("; ")}.` : ""}` });
  }
  function pick(f: File | undefined) { if (f) read(f); }

  const insurerId = (auto?.insurer_code && insurers.find((i) => i.code === auto.insurer_code)?.id) || cur.insurer_id;
  const fromId = auto?.valid_from ?? cur.valid_from, toId = auto?.valid_to ?? cur.valid_to;

  return (
    <EditForm action={issuePolicyAction} backHref="/seguros" submitLabel="Crear seguro">
      <Card title="Solicitud que se emitió">
        <label className="block space-y-1.5 text-sm font-medium sm:col-span-2">Solicitud
          <select name="request_id" value={cur.id} onChange={(e) => { setId(e.target.value); setAuto(null); setNote(null); }} className="field w-full font-normal">
            {pending.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
      </Card>

      <section className="glass rounded-2xl p-5">
        <h2 className="mb-3 text-base font-semibold">PDF del seguro</h2>
        <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f && input.current) { const dt = new DataTransfer(); dt.items.add(f); input.current.files = dt.files; pick(f); } }}
          className={`flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-2 border-dashed px-4 py-8 text-center text-sm transition-colors ${over ? "border-brand bg-brand/10" : "border-line"}`}>
          <span className="font-medium">{busy ? "Leyendo el PDF…" : "Arrastrá el PDF acá o tocá para elegirlo"}</span>
          <span className="text-xs text-muted">Se leen el número de póliza, las fechas, el premio y el vencimiento del pago. PDF, JPG o PNG, hasta 4 MB.</span>
          <input ref={input} type="file" name="file" required accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        {input.current?.files?.[0] && <p className="mt-2 text-sm">Archivo: {input.current.files[0].name}</p>}
        {note && <p role="status" className={`mt-2 text-sm ${note.ok ? "text-emerald-600 dark:text-emerald-400" : "text-amber-700 dark:text-amber-300"}`}>{note.text}</p>}
      </section>

      <div key={`${cur.id}-${ver}`} className="space-y-5">
        <Card title="Datos de la póliza">
          <Pick name="insurer_id" label="Aseguradora" value={insurerId} options={insurers.map((i) => [i.id, i.name])} />
          <Field name="policy_number" label="Número de póliza" value={auto?.policy_number} />
          <Field name="endorsement" label="Endoso" value={auto?.endorsement} />
          <Field name="valid_from" label="Desde" type="date" value={fromId} />
          <Field name="valid_to" label="Hasta" type="date" value={toId} />
          <Field name="premium_total" label="Premio total ($)" value={auto?.premium_total} />
          <Field name="payment_due" label="Vence el pago" type="date" value={auto?.payment_due} />
          <Field name="paid_on" label="Pagada el" type="date" />
          <Field name="medical_sum" label="Gastos médicos ($)" value={auto?.medical_sum} />
          <Field name="activity" label="Actividad" value={auto?.activity ?? cur.activity} />
          <Field name="coverage_scope" label="Alcance de la cobertura" value={auto?.coverage_scope} wide />
        </Card>
      </div>
    </EditForm>
  );
}
