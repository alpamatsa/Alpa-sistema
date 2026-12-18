export const STATUS_LABEL: Record<string, string> = {
  vigente: "Vigente", por_vencer: "Por vencer", vencida: "Vencida", programada: "Programada",
  solicitada: "Solicitada", en_tramite: "En trámite", anulada: "Anulada",
};
export const STATUS_CLASS: Record<string, string> = {
  vigente: "!bg-emerald-500/15 !text-emerald-700 dark:!text-emerald-300",
  por_vencer: "!bg-amber-500/15 !text-amber-700 dark:!text-amber-300",
  vencida: "!bg-red-500/15 !text-red-700 dark:!text-red-300",
  en_tramite: "!bg-sky-500/15 !text-sky-700 dark:!text-sky-300",
  solicitada: "!bg-sky-500/15 !text-sky-700 dark:!text-sky-300",
};
export const WORKFLOW: [string, string][] = [["solicitada", "Solicitada"], ["en_tramite", "En trámite"], ["emitida", "Emitida"], ["anulada", "Anulada"]];
export const COVERAGE: [string, string][] = [["ap", "Accidentes personales"], ["art", "ART"], ["a_confirmar", "A confirmar"]];
export const ars = (v: unknown) => (v === null || v === undefined ? "—" : `$ ${Number(v).toLocaleString("es-AR", { maximumFractionDigits: 0 })}`);
export const date = (d: unknown) => (typeof d === "string" && d ? d.split("-").reverse().join("/") : "—");
export const dash = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));
export const fmtCuit = (c: unknown) => { const s = String(c ?? ""); return /^\d{11}$/.test(s) ? `${s.slice(0, 2)}-${s.slice(2, 10)}-${s.slice(10)}` : "—"; };
