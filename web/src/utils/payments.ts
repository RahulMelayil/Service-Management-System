import type { PaymentMode } from '../api/types';

/** How each way of paying is shown. UPI is how GPay, PhonePe and Paytm payments arrive. */
export const MODE_OPTIONS: { value: PaymentMode; label: string }[] = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI / GPay' },
  { value: 'CARD', label: 'Card' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer' },
];

const LABELS: Record<string, string> = { ...Object.fromEntries(MODE_OPTIONS.map((m) => [m.value, m.label])), CREDIT: 'On credit' };
export const modeLabel = (m: string) => LABELS[m] ?? m;

/** "Cash ₹3,000 + UPI / GPay ₹2,000": what was received, by way of payment. */
export function paidByMode(payments: { amount: string | number; mode: string }[], money: (v: number) => string) {
  const by = new Map<string, number>();
  for (const p of payments) by.set(p.mode, (by.get(p.mode) ?? 0) + Number(p.amount));
  return [...by.entries()].map(([m, v]) => `${modeLabel(m)} ${money(v)}`).join(' + ');
}
