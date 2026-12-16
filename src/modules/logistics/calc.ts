/**
 * Calculadora de unidades de logística (port del sistema anterior).
 * Convierte la cantidad vendida (en la unidad de Contagram del material) en piezas, metros y peso.
 * Reglas: piezas, cajas y barras se redondean siempre hacia arriba; si falta un dato, el resultado
 * queda vacío (pendiente) y se agrega un aviso: nunca se estima.
 */
export type Material = {
  id: string;
  name: string;
  contagram_unit: string | null;
  piece: string | null;
  length_m: number | null;
  pieces_per_m2: number | null;
  pieces_per_box: number | null;
  m2_per_box: number | null;
  weight_kg: number | null;
  weight_basis: string | null;
  status: string | null;
  notes: string | null;
};

export type CalcResult = {
  pieceQty: number | null;
  logisticUnit: string | null;
  meters: number | null;
  pieceLength: number | null;
  weightKg: number | null;
  warnings: string[];
};

const r2 = (x: number) => Math.round(x * 100) / 100;
const r1 = (x: number) => Math.round(x * 10) / 10;
const up = (x: number) => Math.ceil(x - 1e-9);
const pos = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

export function calculate(m: Material | null, quantity: number): CalcResult {
  const res: CalcResult = { pieceQty: null, logisticUnit: null, meters: null, pieceLength: null, weightKg: null, warnings: [] };
  if (!m) { res.warnings.push("El producto no está vinculado a un material de logística."); return res; }
  const q = Number(quantity);
  const length = m.length_m;
  if (pos(length)) res.pieceLength = length;
  if (!(q > 0)) return res;

  const u = (m.contagram_unit ?? "").toLowerCase();
  let pieces: number | null = null;
  let boxes: number | null = null;
  if (u === "m2") {
    if (pos(m.pieces_per_m2)) { pieces = up(q * m.pieces_per_m2); res.logisticUnit = m.piece || "pieza"; }
    else if (pos(m.m2_per_box)) {
      boxes = up(q / m.m2_per_box); res.logisticUnit = "caja";
      if (pos(m.pieces_per_box)) pieces = boxes * m.pieces_per_box;
    } else res.warnings.push("Falta piezas por m² o m² por caja en Materiales.");
  } else if (u === "ml") {
    if (pos(length)) { pieces = up(q / length); res.logisticUnit = m.piece || "barra"; }
    else res.warnings.push("Falta el largo de la barra en Materiales.");
  } else if (u === "pieza") {
    pieces = up(q); res.logisticUnit = m.piece || "unidad";
  } else res.warnings.push("El material no tiene unidad de Contagram.");

  res.pieceQty = res.logisticUnit === "caja" ? boxes : pieces;
  if (pieces !== null && pos(length)) res.meters = r2(pieces * length);
  else if (u === "ml") res.meters = r2(q);

  const base = (m.weight_basis ?? "").toLowerCase();
  if (pos(m.weight_kg)) {
    if (base === "ml" && res.meters !== null) res.weightKg = r1(res.meters * m.weight_kg);
    else if (base === "pieza" && pieces !== null) res.weightKg = r1(pieces * m.weight_kg);
    else if (base === "caja" && boxes !== null) res.weightKg = r1(boxes * m.weight_kg);
    else if (base === "m2" && u === "m2") res.weightKg = r1(q * m.weight_kg);
    if (res.weightKg === null) res.warnings.push("No se puede calcular el peso con los datos de Materiales.");
  } else res.warnings.push("El material no tiene peso cargado.");
  if (m.status && m.status !== "OK") res.warnings.push(`Dato del material en estado ${m.status}${m.notes ? `: ${m.notes}` : "."}`);
  return res;
}
