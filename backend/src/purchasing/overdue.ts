import type { Prisma } from '../generated/prisma/client.js';

/** A dealer invoice is overdue once its due date is before today and it still has a balance. */
export const overduePurchaseWhere = (now = new Date()): Prisma.PurchaseInvoiceWhereInput => ({
  status: { in: ['UNPAID', 'PARTIAL'] },
  dueDate: { lt: new Date(now.getFullYear(), now.getMonth(), now.getDate()) },
});
