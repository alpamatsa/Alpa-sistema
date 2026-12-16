// Calculo de totales de un presupuesto. La base de datos (public.create_quote) recalcula lo mismo al guardar;
// esto es la vista previa en pantalla y el desglose del PDF.
export const VAT_RATES = [0, 2.5, 5, 10.5, 21, 27] as const;

export type QuoteLine = { quantity: number; unitPrice: number; discountPct: number; vatRate: number };

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const lineGross = (l: QuoteLine) => l.quantity * l.unitPrice;
export const lineNet = (l: QuoteLine) => r2(l.quantity * l.unitPrice * (1 - l.discountPct / 100));
export const lineVat = (l: QuoteLine) => r2(lineNet(l) * l.vatRate / 100);

export function quoteTotals(lines: QuoteLine[]) {
  const byVat = new Map<number, { base: number; vat: number }>();
  let gross = 0, net = 0;
  for (const l of lines) {
    gross += lineGross(l); net += lineNet(l);
    const e = byVat.get(l.vatRate) ?? { base: 0, vat: 0 };
    e.base += lineNet(l); e.vat += lineVat(l); byVat.set(l.vatRate, e);
  }
  const vatTotal = [...byVat.values()].reduce((a, e) => a + e.vat, 0);
  return { gross: r2(gross), discount: r2(gross - net), net: r2(net), byVat: [...byVat.entries()].sort((a, b) => a[0] - b[0]), vatTotal: r2(vatTotal), total: r2(net + vatTotal) };
}

export const money = (n: number) => n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
