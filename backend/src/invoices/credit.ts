import { D, money } from '../common/money.js';
import type { Prisma } from '../generated/prisma/client.js';

type Db = Pick<Prisma.TransactionClient, 'invoice'>;

export const startOfToday = (now = new Date()) => new Date(now.getFullYear(), now.getMonth(), now.getDate());

/** An invoice is overdue once its due date is before today and it still has a balance. */
export const overdueWhere = (now = new Date()): Prisma.InvoiceWhereInput => ({
  status: { in: ['UNPAID', 'PARTIAL'] },
  dueDate: { lt: startOfToday(now) },
});

/** Where the customer stands on credit: what is owed, what is overdue, and whether billing is blocked. */
export async function billingStatus(db: Db, customerId: string) {
  const [open, late] = await Promise.all([
    db.invoice.findMany({
      where: { customerId, status: { in: ['UNPAID', 'PARTIAL'] } },
      select: { total: true, amountPaid: true },
    }),
    db.invoice.findMany({
      where: { customerId, ...overdueWhere() },
      select: { id: true, invoiceNo: true, dueDate: true, total: true, amountPaid: true },
      orderBy: { dueDate: 'asc' },
    }),
  ]);
  const overdue = late.map((i) => ({
    id: i.id,
    invoiceNo: i.invoiceNo,
    dueDate: i.dueDate,
    balance: money(D(i.total).minus(i.amountPaid)),
  }));
  return {
    blocked: overdue.length > 0,
    outstanding: money(open.reduce((s, i) => s.plus(i.total).minus(i.amountPaid), D(0))),
    overdueAmount: money(overdue.reduce((s, i) => s.plus(i.balance), D(0))),
    overdue,
  };
}

/** Due date for an invoice raised on `invoiceDate`: COD is due that day, credit customers get their credit days. */
export function dueDateFor(invoiceDate: Date, customer: { paymentTerms: 'COD' | 'CREDIT'; creditDays: number }) {
  const days = customer.paymentTerms === 'CREDIT' ? customer.creditDays : 0;
  return new Date(invoiceDate.getTime() + days * 86_400_000);
}
