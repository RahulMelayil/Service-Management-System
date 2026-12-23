import { BadRequestException } from '@nestjs/common';
import { D, money } from './money.js';
import type { PaymentMode } from '../generated/prisma/client.js';

export interface PaymentLine {
  amount: number;
  mode: PaymentMode;
  reference?: string;
}

interface Input {
  amount?: number;
  mode?: PaymentMode;
  reference?: string;
  payment?: PaymentLine; // the older single-payment field
  payments?: PaymentLine[]; // one receipt paid in several ways: cash + UPI, cash + cheque ...
}

/** Whatever form the request used, the payments to record as a plain list. */
export function paymentLines(input: Input): PaymentLine[] {
  const list = input.payments?.length
    ? input.payments
    : input.payment
      ? [input.payment]
      : input.amount !== undefined && input.mode
        ? [{ amount: input.amount, mode: input.mode, reference: input.reference }]
        : [];
  return list.filter((p) => p.amount > 0).map((p) => ({ amount: p.amount, mode: p.mode, reference: p.reference?.trim() || undefined }));
}

export const sumOf = (lines: PaymentLine[]) => lines.reduce((s, p) => s.plus(p.amount), D(0));

/** Throws unless the lines add up to no more than what is owed. */
export function assertWithin(lines: PaymentLine[], owed: number | string, what = 'the balance') {
  const total = sumOf(lines);
  if (total.greaterThan(D(owed).plus(0.01))) {
    throw new BadRequestException(`The payments add up to ₹${money(total)}, which is more than ${what} (₹${money(owed)})`);
  }
}
