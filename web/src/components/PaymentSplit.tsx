import { Box, Button, IconButton, MenuItem, TextField, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import AddIcon from '@mui/icons-material/Add';
import type { PaymentMode } from '../api/types';
import { fmtMoney } from '../utils/format';
import { MODE_OPTIONS } from '../utils/payments';

export interface PayRow {
  mode: PaymentMode;
  amount: string;
  reference: string;
}

export const newPayRow = (mode: PaymentMode = 'CASH', amount = ''): PayRow => ({ mode, amount, reference: '' });

/** The rows with an amount, as the payments to send. */
export const payRowsToPayments = (rows: PayRow[]) =>
  rows.filter((r) => Number(r.amount) > 0).map((r) => ({ amount: Number(r.amount), mode: r.mode, reference: r.reference.trim() || undefined }));

export const payRowsTotal = (rows: PayRow[]) => rows.reduce((s, r) => s + (Number(r.amount) > 0 ? Number(r.amount) : 0), 0);

const HINT: Partial<Record<PaymentMode, string>> = {
  UPI: 'UPI ref / transaction id', CHEQUE: 'Cheque no.', BANK_TRANSFER: 'UTR / reference', CARD: 'Last 4 digits / approval code',
};

/**
 * One receipt paid in several ways: add a row per method (cash, UPI / GPay, cheque ...) and give the amount for each.
 * `due` is the most that can be taken; the form shows what has been entered and what is left.
 * Leave it out when the bill is in another application: any amount can then be entered.
 */
export function PaymentSplit({ rows, onChange, due, modes }: { rows: PayRow[]; onChange: (rows: PayRow[]) => void; due?: number; modes?: PaymentMode[] }) {
  const options = modes ? MODE_OPTIONS.filter((m) => modes.includes(m.value)) : MODE_OPTIONS;
  const total = payRowsTotal(rows);
  const left = due === undefined ? 0 : Math.round((due - total) * 100) / 100;
  const set = (i: number, patch: Partial<PayRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const usedModes = new Set(rows.map((r) => r.mode));

  const addRow = () => {
    const next = options.find((o) => !usedModes.has(o.value))?.value ?? options[0].value;
    onChange([...rows, newPayRow(next, left > 0 ? String(left) : '')]);
  };

  return (
    <Box sx={{ display: 'grid', gap: 1.5 }}>
      {rows.map((r, i) => {
        const others = payRowsTotal(rows.filter((_, j) => j !== i));
        const rest = due === undefined ? 0 : Math.round((due - others) * 100) / 100;
        return (
          <Box key={i} sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr 1fr', sm: '1.1fr 1fr 1.3fr auto' }, alignItems: 'center' }}>
            <TextField select label="Paid by" value={r.mode} onChange={(e) => set(i, { mode: e.target.value as PaymentMode })}>
              {options.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
            </TextField>
            <TextField
              type="number"
              label="Amount (₹)"
              value={r.amount}
              onChange={(e) => set(i, { amount: e.target.value })}
              slotProps={{ htmlInput: { min: 0, step: '0.01' } }}
              helperText={rows.length > 1 && rest > 0 && Number(r.amount) !== rest ? (
                <Box component="span" onClick={() => set(i, { amount: String(rest) })} sx={{ cursor: 'pointer', color: 'primary.main' }}>Use the rest ({fmtMoney(rest)})</Box>
              ) : undefined}
            />
            <TextField label="Reference" placeholder={HINT[r.mode] ?? 'Optional'} value={r.reference} onChange={(e) => set(i, { reference: e.target.value })} sx={{ gridColumn: { xs: '1 / span 2', sm: 'auto' } }} />
            <IconButton onClick={() => onChange(rows.filter((_, j) => j !== i))} disabled={rows.length === 1} aria-label="Remove this method" sx={{ justifySelf: 'start' }}><DeleteIcon /></IconButton>
          </Box>
        );
      })}

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Button size="small" startIcon={<AddIcon />} onClick={addRow} disabled={rows.length >= 8}>Add another method</Button>
        <Box sx={{ flexGrow: 1 }} />
        <Typography variant="body2" color={left < -0.009 ? 'error' : 'text.secondary'} sx={{ textAlign: 'right' }}>
          Received <b>{fmtMoney(total)}</b>{due === undefined ? '' : ` of ${fmtMoney(due)}`}
          {due === undefined ? '' : left < -0.009 ? ` · ${fmtMoney(-left)} too much` : left > 0.009 ? ` · ${fmtMoney(left)} still to pay` : ' · fully paid'}
        </Typography>
      </Box>
    </Box>
  );
}

/** Ready to save: something entered, and not more than is due. */
export const payRowsValid = (rows: PayRow[], due: number) => {
  const t = payRowsTotal(rows);
  return t > 0 && t <= due + 0.01;
};
