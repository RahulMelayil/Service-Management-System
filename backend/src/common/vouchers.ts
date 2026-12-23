import { NumberSeriesService } from './number-series.service.js';
import type { Prisma } from '../generated/prisma/client.js';

/** The next voucher number, e.g. COL-2026-000012 for money collected or REM-2026-000003 for a reimbursement. Call inside the transaction. */
export async function nextVoucher(series: NumberSeriesService, tx: Prisma.TransactionClient, kind: 'COL' | 'REM') {
  const prefix = `${kind}-${new Date().getFullYear()}`;
  return NumberSeriesService.format(prefix, await series.next(tx, prefix));
}
