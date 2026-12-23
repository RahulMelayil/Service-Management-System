import { Prisma } from '../generated/prisma/client.js';

type Num = string | number | Prisma.Decimal | null | undefined;

export const D = (v: Num) => new Prisma.Decimal(v ?? 0);
export const money = (v: Num) => D(v).toDecimalPlaces(2).toNumber();

interface LineLike {
  spares: { qty: number; unitPrice: Prisma.Decimal; gstRate: Prisma.Decimal; chargeable: boolean }[];
  charges: { amount: Prisma.Decimal; gstRate: Prisma.Decimal }[];
  payments: { amount: Prisma.Decimal }[];
}

/** Totals for a service ticket: chargeable spares + service charges. No tax is charged here: the tax invoice is raised elsewhere. */
export function computeTicketTotals(t: LineLike) {
  let taxable = D(0);
  const tax = D(0);
  for (const s of t.spares) {
    if (!s.chargeable) continue;
    const value = D(s.unitPrice).times(s.qty);
    taxable = taxable.plus(value);
  }
  for (const c of t.charges) {
    taxable = taxable.plus(c.amount);
  }
  const total = taxable.plus(tax);
  const paid = t.payments.reduce((sum, p) => sum.plus(p.amount), D(0));
  return {
    taxable: money(taxable),
    tax: money(tax),
    total: money(total),
    paid: money(paid),
    balance: money(total.minus(paid)),
  };
}
