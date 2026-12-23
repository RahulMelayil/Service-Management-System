import dayjs from 'dayjs';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

export const fmtMoney = (v: number | string | null | undefined) => inr.format(Number(v ?? 0));
export const fmtDate = (d: string | null | undefined) => (d ? dayjs(d).format('DD MMM YYYY') : '—');
export const fmtDateTime = (d: string | null | undefined) => (d ? dayjs(d).format('DD MMM YYYY, hh:mm A') : '—');
export const label = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
