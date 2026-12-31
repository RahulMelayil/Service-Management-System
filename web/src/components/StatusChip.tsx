import { Chip } from '@mui/material';
import type { TicketStatus } from '../api/types';
import { label } from '../utils/format';

const COLORS: Record<TicketStatus, 'default' | 'info' | 'primary' | 'warning' | 'success' | 'secondary' | 'error'> = {
  NEW: 'info',
  ASSIGNED: 'primary',
  IN_PROGRESS: 'warning',
  ON_HOLD: 'secondary',
  CLOSED: 'success',
  INVOICED: 'success', // closed, from when job cards were made here
  CANCELLED: 'default',
};

/** Under the status: whether the bill raised for this request has been paid. Nothing until it is billed. */
export function PaymentTag({ state }: { state?: 'PENDING' | 'COLLECTED' | null }) {
  if (!state) return null;
  return <Chip size="small" variant="outlined" color={state === 'COLLECTED' ? 'success' : 'warning'} label={state === 'COLLECTED' ? 'Payment collected' : 'Payment pending'} />;
}

export function StatusChip({ status }: { status: TicketStatus }) {
  return <Chip size="small" color={COLORS[status]} label={label(status === 'INVOICED' ? 'CLOSED' : status)} />;
}
