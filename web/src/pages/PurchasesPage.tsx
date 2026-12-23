import { useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import dayjs from 'dayjs';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { useAuth } from '../auth/AuthContext';
import { Pager } from '../components/Pager';
import type { Dealer, Paged, PaymentMode, PurchaseDetail, PurchaseRow, PurchaseStatus } from '../api/types';
import { fmtDate, fmtDateTime, fmtMoney, label } from '../utils/format';

const STATUS_COLOR: Record<PurchaseStatus, 'error' | 'warning' | 'success'> = { UNPAID: 'error', PARTIAL: 'warning', PAID: 'success' };

const PAYMENT_FILTERS = [
  { value: '', label: 'All' },
  { value: 'unpaid', label: 'Unpaid (incl. part-paid)' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'paid', label: 'Paid' },
];

function PurchaseDialog({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => void }) {
  const { data: p, setData } = useFetch<PurchaseDetail>(id ? `/purchases/${id}` : null);
  const [paying, setPaying] = useState(false);
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<PaymentMode>('BANK_TRANSFER');
  const [reference, setReference] = useState('');
  const [paidAt, setPaidAt] = useState(dayjs().format('YYYY-MM-DD'));
  const [err, setErr] = useState('');

  const pay = async () => {
    setErr('');
    try {
      const { data } = await api.post<PurchaseDetail>(`/purchases/${id}/payments`, { amount: Number(amount), mode, reference: reference || undefined, paidAt });
      setData(data);
      setPaying(false);
      setReference('');
      onChanged();
    } catch (e) { setErr(errorMessage(e)); }
  };

  return (
    <Dialog open={!!id} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>{p ? `${p.dealer.name} · ${p.invoiceNo}` : 'Purchase invoice'}</DialogTitle>
      <DialogContent sx={{ overflowX: 'auto' }}>
        {p && (
          <>
            <Typography variant="body2" color="text.secondary" gutterBottom>
              Dated {fmtDate(p.invoiceDate)} · due {fmtDate(p.dueDate)} · entered by {p.createdBy.name}{p.notes ? ` · ${p.notes}` : ''}
            </Typography>
            {p.isOverdue && <Alert severity="error" sx={{ mb: 1 }}>Payment of {fmtMoney(p.balance)} to {p.dealer.name} was due on {fmtDate(p.dueDate)}.</Alert>}
            <Table size="small">
              <TableHead>
                <TableRow><TableCell>Part</TableCell><TableCell align="right">Qty</TableCell><TableCell align="right">Unit cost</TableCell><TableCell align="right">Amount</TableCell><TableCell align="right">Stock now</TableCell></TableRow>
              </TableHead>
              <TableBody>
                {p.items.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell>{i.sparePart.partNo} · {i.sparePart.name}</TableCell>
                    <TableCell align="right">{i.qty}</TableCell>
                    <TableCell align="right">{fmtMoney(i.unitCost)}</TableCell>
                    <TableCell align="right">{fmtMoney(i.total)}</TableCell>
                    <TableCell align="right">{i.sparePart.stockQty}</TableCell>
                  </TableRow>
                ))}
                <TableRow sx={{ '& td': { fontWeight: 700 } }}>
                  <TableCell colSpan={3} align="right">Total</TableCell>
                  <TableCell align="right">{fmtMoney(p.total)}</TableCell><TableCell />
                </TableRow>
                <TableRow>
                  <TableCell colSpan={4} align="right">Paid to dealer</TableCell>
                  <TableCell align="right">{fmtMoney(p.amountPaid)}</TableCell><TableCell />
                </TableRow>
                <TableRow sx={{ '& td': { fontWeight: 700, color: p.balance > 0 && p.isOverdue ? 'error.main' : undefined } }}>
                  <TableCell colSpan={4} align="right">Balance payable</TableCell>
                  <TableCell align="right">{fmtMoney(p.balance)}</TableCell><TableCell />
                </TableRow>
              </TableBody>
            </Table>

            <Box sx={{ display: 'flex', alignItems: 'center', mt: 2, mb: 0.5 }}>
              <Typography variant="overline" sx={{ flexGrow: 1 }}>Payments to dealer</Typography>
              {p.balance > 0 && <Button size="small" variant="outlined" onClick={() => { setAmount(String(p.balance)); setErr(''); setPaying(true); }}>Record payment</Button>}
            </Box>
            {p.payments.length === 0 && <Typography variant="body2" color="text.secondary">Nothing paid yet.</Typography>}
            {p.payments.map((x) => (
              <Typography key={x.id} variant="body2">
                {fmtDateTime(x.paidAt)} · {fmtMoney(x.amount)} · {label(x.mode)}{x.reference ? ` (${x.reference})` : ''} · {x.createdBy.name}
              </Typography>
            ))}
          </>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>

      <Dialog open={paying} onClose={() => setPaying(false)} fullWidth maxWidth="xs">
        <DialogTitle>Record payment to {p?.dealer.name}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {err && <Alert severity="error">{err}</Alert>}
          <TextField type="number" label="Amount (₹)" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <TextField type="date" label="Paid on" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField select label="Mode" value={mode} onChange={(e) => setMode(e.target.value as PaymentMode)}>
            {(['BANK_TRANSFER', 'UPI', 'CHEQUE', 'CASH', 'CARD'] as PaymentMode[]).map((m) => <MenuItem key={m} value={m}>{label(m)}</MenuItem>)}
          </TextField>
          <TextField label="Reference (UTR / cheque no.)" value={reference} onChange={(e) => setReference(e.target.value)} />
        </DialogContent>
        <DialogActions><Button onClick={() => setPaying(false)}>Cancel</Button><Button variant="contained" disabled={!(Number(amount) > 0)} onClick={pay}>Save</Button></DialogActions>
      </Dialog>
    </Dialog>
  );
}

export default function PurchasesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'SUPER_ADMIN';
  const [searchParams] = useSearchParams();
  const pager = usePager();
  const [search, setSearch] = useState('');
  const [dealerId, setDealerId] = useState('');
  const [payment, setPayment] = useState(searchParams.get('payment') ?? ''); // the overdue pop-up links here with ?payment=overdue
  const { data: dealers } = useFetch<Pick<Dealer, 'id' | 'name'>[]>('/dealers/active');
  const { data, reload, error } = useFetch<Paged<PurchaseRow>>(
    `/purchases?${pager.query}&search=${encodeURIComponent(search)}${dealerId ? `&dealerId=${dealerId}` : ''}${payment ? `&payment=${payment}` : ''}`,
  );
  const [viewing, setViewing] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const remove = async (p: PurchaseRow) => {
    if (!confirm(`Delete ${p.dealer.name} invoice ${p.invoiceNo}? Its quantities are taken back out of stock.`)) return;
    setActionError('');
    try { await api.delete(`/purchases/${p.id}`); await reload(); } catch (e) { setActionError(errorMessage(e)); }
  };

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        <Typography variant="h5" fontWeight={600} sx={{ flexGrow: 1 }}>Purchase invoices</Typography>
        <Button component={RouterLink} to="/dealers" variant="outlined">Dealers</Button>
        <Button component={RouterLink} to="/purchases/new" variant="contained">Receive stock</Button>
      </Box>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        <TextField size="small" label="Search invoice no. / dealer" value={search} onChange={(e) => { setSearch(e.target.value); pager.reset(); }} />
        <TextField size="small" select label="Dealer" value={dealerId} onChange={(e) => { setDealerId(e.target.value); pager.reset(); }} sx={{ minWidth: 200 }}>
          <MenuItem value="">All dealers</MenuItem>
          {dealers?.map((d) => <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>)}
        </TextField>
        <TextField size="small" select label="Payment" value={payment} onChange={(e) => { setPayment(e.target.value); pager.reset(); }} sx={{ minWidth: 210 }}>
          {PAYMENT_FILTERS.map((f) => <MenuItem key={f.value} value={f.value}>{f.label}</MenuItem>)}
        </TextField>
      </Box>
      {(error || actionError) && <Alert severity="error" onClose={() => setActionError('')}>{error || actionError}</Alert>}
      <Card sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Dealer invoice</TableCell><TableCell>Date</TableCell><TableCell>Due</TableCell><TableCell>Dealer</TableCell>
              <TableCell align="right">Total</TableCell><TableCell align="right">Balance</TableCell><TableCell>Payment</TableCell>{isAdmin && <TableCell />}
            </TableRow>
          </TableHead>
          <TableBody>
            {data?.items.map((p) => (
              <TableRow key={p.id} hover sx={{ cursor: 'pointer' }} onClick={() => setViewing(p.id)}>
                <TableCell sx={{ fontWeight: 600 }}>{p.invoiceNo}</TableCell>
                <TableCell>{fmtDate(p.invoiceDate)}</TableCell>
                <TableCell sx={{ color: p.isOverdue ? 'error.main' : undefined, fontWeight: p.isOverdue ? 600 : undefined }}>{fmtDate(p.dueDate)}</TableCell>
                <TableCell>{p.dealer.name}</TableCell>
                <TableCell align="right">{fmtMoney(p.total)}</TableCell>
                <TableCell align="right">{fmtMoney(p.balance)}</TableCell>
                <TableCell>
                  <Chip size="small" color={STATUS_COLOR[p.status]} label={label(p.status)} />
                  {p.isOverdue && <Chip size="small" color="error" variant="outlined" label="Overdue" sx={{ ml: 0.5 }} />}
                </TableCell>
                {isAdmin && (
                  <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                    <Tooltip title={p.status === 'UNPAID' ? 'Delete and take the quantities back out of stock' : 'Payments recorded, so it cannot be deleted'}>
                      <span><IconButton size="small" color="error" disabled={p.status !== 'UNPAID'} onClick={() => remove(p)}><DeleteIcon fontSize="small" /></IconButton></span>
                    </Tooltip>
                  </TableCell>
                )}
              </TableRow>
            ))}
            {data?.items.length === 0 && <TableRow><TableCell colSpan={isAdmin ? 8 : 7} align="center">No purchase invoices found</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Pager pager={pager} total={data?.total ?? 0} />
      </Card>
      <PurchaseDialog key={viewing} id={viewing} onClose={() => setViewing(null)} onChanged={reload} />
    </Box>
  );
}
