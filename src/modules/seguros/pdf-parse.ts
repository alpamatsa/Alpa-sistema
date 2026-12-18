// Lectura de las pólizas en PDF de La Meridional y Federación Patronal. Solo toma lo que encuentra con seguridad;
// lo que no encuentra queda vacío para que se complete a mano.
export type ParsedPolicy = {
  insurer_code?: "meridional" | "patronal";
  policy_number?: string; endorsement?: string;
  valid_from?: string; valid_to?: string;
  premium_total?: number; payment_due?: string;
  medical_sum?: number; activity?: string; coverage_scope?: string;
};

const iso = (d: string, m: string, y: string) => `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
/** "79.707,19" (es-AR) o "94,374.66" (en-US) → número. */
function money(raw: string): number | undefined {
  const s = raw.replace(/[^\d.,]/g, "");
  if (!s) return undefined;
  const lastDot = s.lastIndexOf("."), lastComma = s.lastIndexOf(",");
  const dec = Math.max(lastDot, lastComma);
  const n = dec >= 0 && s.length - dec - 1 <= 2 ? Number(s.slice(0, dec).replace(/[.,]/g, "") + "." + s.slice(dec + 1)) : Number(s.replace(/[.,]/g, ""));
  return Number.isFinite(n) ? n : undefined;
}
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

export function parsePolicyText(text: string): ParsedPolicy {
  const out: ParsedPolicy = {};
  if (/meridional/i.test(text)) out.insurer_code = "meridional";
  else if (/federaci[oó]n\s+patronal/i.test(text)) out.insurer_code = "patronal";

  if (out.insurer_code === "meridional") {
    out.policy_number = text.match(/N°\s*P[ÓO]LIZA\s*\n?\s*(\d{12})/i)?.[1] ?? text.match(/\b(0000\d{8})\b/)?.[1];
    const endo = text.match(/N°\s*DE\s*ENDOSO\s*\n?\s*(\d{6})/i)?.[1];
    if (endo && Number(endo) > 0) out.endorsement = endo;
    const from = text.match(/INICIO DE VIGENCIA\s*\n?\s*(\d{2})\/(\d{2})\/(\d{4})/i), to = text.match(/FIN DE VIGENCIA\s*\n?\s*(\d{2})\/(\d{2})\/(\d{4})/i);
    if (from) out.valid_from = iso(from[1], from[2], from[3]);
    if (to) out.valid_to = iso(to[1], to[2], to[3]);
    const prem = text.match(/\bPREMIO\s*\$\s*([\d.,]+)/);
    if (prem) out.premium_total = money(prem[1]);
    const due = text.match(/CUOTA\s+VENCIMIENTO\s+IMPORTE\s*\n?\s*\d+\s+(\d{2})\/(\d{2})\/(\d{4})/i);
    if (due) out.payment_due = iso(due[1], due[2], due[3]);
    const med = text.match(/Gastos M[ée]dicos por Accidente\s*\$\s*([\d.,]+)/i);
    if (med) out.medical_sum = money(med[1]);
    const act = text.match(/\nACTIVIDAD\s*\n([^\n]+(?:\n[^\n]+)?)\nGRUPO/);
    if (act) out.activity = clean(act[1]);
    const scope = text.match(/MBITO DE COBERTURA\s*\n([^\n]+)\nCANTIDAD/);
    if (scope) out.coverage_scope = clean(scope[1]);
  }

  if (out.insurer_code === "patronal") {
    const pol = text.match(/P[óo]liza:\s*(\d{2})-(\d{8})/i);
    if (pol) out.policy_number = `${pol[1]} - ${pol[2]}`;
    const v = text.match(/Desde\s+[\d:]+\s*Hs\.?\s*del\s+(\d{2})-(\d{2})-(\d{4})\s+Hasta\s+[\d:]+\s*Hs\.?\s*del\s+(\d{2})-(\d{2})-(\d{4})/i);
    if (v) { out.valid_from = iso(v[1], v[2], v[3]); out.valid_to = iso(v[4], v[5], v[6]); }
    const prem = text.match(/TOTAL:\s*([\d.,]+)/) ?? text.match(/PREMIO DEL ENDOSO\s*([\d.,]+)/);
    if (prem) out.premium_total = money(prem[1]);
    const due = text.match(/Fecha l[ií]mite pago\s+(\d{2})-(\d{2})-(\d{4})/i);
    if (due) out.payment_due = iso(due[1], due[2], due[3]);
    const med = text.match(/\n040\s*\n[\d,.]+\s*\n[\d,.]+\s*\n([\d,]+\.\d{2})\s*\n/);
    if (med) out.medical_sum = money(med[1]);
    const plan = text.match(/\d+\s+\d+\s*-\s*(PLAN [A-ZÁÉÍÓÚ ]+)/);
    if (plan) out.activity = clean(`A.P. Actividad + (${plan[1].toLowerCase()})`);
  }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined && v !== "")) as ParsedPolicy;
}
