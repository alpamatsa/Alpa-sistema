"use client";

import { useActionState } from "react";
import { uploadPurchaseFileAction } from "@/modules/purchases/file";
import type { FormState } from "@/shared/ui/edit-form";

export function FileUpload({ docId, hasFile }: { docId: string; hasFile: boolean }) {
  const [state, run, pending] = useActionState<FormState, FormData>(uploadPurchaseFileAction.bind(null, docId), { error: null, ok: false });
  return (
    <form action={run} className="flex flex-wrap items-center gap-3">
      <input type="file" name="file" required accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="field max-w-sm text-sm font-normal" />
      <button type="submit" disabled={pending} className="btn-ghost">{pending ? "Subiendo…" : hasFile ? "Reemplazar archivo" : "Adjuntar archivo"}</button>
      {state.error && <p role="alert" className="w-full text-sm text-danger">{state.error}</p>}
      {state.ok && !state.error && <p role="status" className="w-full text-sm text-emerald-600 dark:text-emerald-400">Archivo guardado.</p>}
    </form>
  );
}
