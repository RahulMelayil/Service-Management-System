import { Prisma } from '../generated/prisma/client.js';
import { D } from './money.js';

export interface DocLine {
  productId?: string | null;
  description: string;
  hsnSac?: string | null;
  qty: number;
  unit?: string | null;
  unitPrice: Prisma.Decimal | number;
  gstRate?: Prisma.Decimal | number; // ignored
}

/**
 * Line values and the rounded total shared by job cards and estimates. No tax is applied: whatever rate a line
 * carries is ignored, so tax and HSN/SAC never appear on these documents (the tax invoice is raised elsewhere).
 * The total is rounded to the whole rupee, with the difference kept as roundOff
 * (e.g. 29,830.40 becomes 29,830.00 with a round off of -0.40).
 */
export function computeDocument(lines: DocLine[], isInterState: boolean) {
  let subtotal = D(0);
  let tax = D(0);
  const items = lines.map((l) => {
    const taxable = D(l.unitPrice).times(l.qty).toDecimalPlaces(2);
    // Intra-state: each half (CGST, SGST) is rounded on its own, so the two always match, as on the printed invoice.
    const taxAmount = D(0);
    subtotal = subtotal.plus(taxable);
    tax = tax.plus(taxAmount);
    return {
      productId: l.productId ?? undefined,
      description: l.description,
      hsnSac: undefined,
      qty: l.qty,
      unit: l.unit?.trim() || 'Nos',
      unitPrice: l.unitPrice,
      gstRate: D(0),
      taxable,
      taxAmount,
      total: taxable.plus(taxAmount),
    };
  });
  const cgst = isInterState ? D(0) : tax.div(2);
  const sgst = isInterState ? D(0) : tax.div(2);
  const igst = isInterState ? tax : D(0);
  const grand = subtotal.plus(tax);
  const total = grand.toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
  return { items, subtotal, cgst, sgst, igst, roundOff: total.minus(grand), total };
}
