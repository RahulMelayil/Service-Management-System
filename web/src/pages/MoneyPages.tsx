import { useEffect, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router';
import dayjs from 'dayjs';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import EditIcon from '@mui/icons-material/EditOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { useAuth } from '../auth/AuthContext';
import { Pager } from '../components/Pager';
import type { MoneyRow, MoneyStatus, MoneySummary, MoneyType, Paged, PaymentMode, UserRow } from '../api/types';
import { fmtDate, fmtMoney } from '../utils/format';
import { MODE_OPTIONS, modeLabel } from '../utils/payments';

type Kind = 'collections' | 'reimbursements';
type Page = Paged<MoneyRow> & { summary: MoneySummary };

const STATUS_LABEL: Record<MoneyStatus, string> = { PENDING: 'Waiting for approval', APPROVED: 'Approved', REJECTED: 'Rejected', CLOSED: 'Closed' };
const STATUS_COLOR: Record<MoneyStatus, 'warning' | 'info' | 'error' | 'success'> = { PENDING: 'warning', APPROVED: 'info', REJECTED: 'error', CLOSED: 'success' };
const TYPE_LABEL: Record<MoneyType, string> = { GST: 'GST amount', JOB: 'Job amount' };

const CONFIG = {
  collections: {
    title: 'Collected amount',
    blurb: 'Record money you collect from customers. Each entry goes to the Service head, who approves it and closes it once the money has been handed in.',
    newLabel: 'Record collection',
    dateLabel: 'Collected on',
  },
  reimbursements: {
    title: 'Reimbursement',
    blurb: 'Claim back money you spent for the company. Each claim goes to the Service head, who approves it and closes it once you have been paid.',
    newLabel: 'New claim',
    dateLabel: 'Spent on',
  },
} as const;

const blank = { description: '', invoiceNo: '', particular: '', amount: '', paymentMode: 'CASH' as PaymentMode, amountType: 'JOB' as MoneyType, narration: '', date: dayjs().format('YYYY-MM-DD') };

function MoneyList({ kind }: { kind: Kind }) {
  const cfg = CONFIG[kind];
  const { user, hasRole } = useAuth();
  const approver = hasRole('SERVICE_HEAD'); // the Service head and admin
  const [searchParams] = useSearchParams();
  const pager = usePager();
  const [status, setStatus] = useState(searchParams.get('status') ?? ''); // alerts and the dashboard link here
  const [staffId, setStaffId] = useState(searchParams.get('staffId') ?? '');
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const qs = new URLSearchParams({ page: String(pager.page + 1), limit: String(pager.limit) });
  if (status) qs.set('status', status);
  if (staffId && approver) qs.set('staffId', staffId);
  if (type) qs.set('amountType', type);
  if (search.trim()) qs.set('search', search.trim());
  if (from) qs.set('from', from);
  if (to) qs.set('to', to);
  const { data, reload, error } = useFetch<Page>(`/${kind}?${qs}`);
  const { data: staff } = useFetch<Paged<UserRow>>(approver ? '/users?limit=100' : null);

  const [editing, setEditing] = useState<MoneyRow | null | undefined>(undefined); // undefined = closed, null = new
  const [form, setForm] = useState(blank);
  const [formError, setFormError] = useState('');
  const [deciding, setDeciding] = useState<{ row: MoneyRow; action: 'approve' | 'close' } | null>(null);
  const [note, setNote] = useState('');
  const [actionError, setActionError] = useState('');

  useEffect(() => { pager.reset(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [status, staffId, type, search, from, to]);

  const openForm = (r: MoneyRow | null) => {
    setFormError('');
    setForm(r ? {
      description: r.description, invoiceNo: r.invoiceNo ?? '', particular: r.particular ?? '', amount: String(Number(r.amount)), paymentMode: r.paymentMode,
      amountType: r.amountType, narration: r.narration ?? '', date: dayjs(r.collectedAt ?? r.spentAt).format('YYYY-MM-DD'),
    } : blank);
    setEditing(r);
  };

  const save = async () => {
    setFormError('');
    const body = kind === 'collections'
      ? { description: form.description.trim(), invoiceNo: form.invoiceNo.trim(), amount: Number(form.amount), paymentMode: form.paymentMode, amountType: form.amountType, collectedAt: form.date }
      : { description: form.description.trim(), particular: form.particular.trim(), amount: Number(form.amount), paymentMode: form.paymentMode, amountType: form.amountType, narration: form.narration.trim() || undefined, spentAt: form.date };
    try {
      if (editing) await api.patch(`/${kind}/${editing.id}`, body);
      else await api.post(`/${kind}`, body);
      setEditing(undefined);
      await reload();
    } catch (e) { setFormError(errorMessage(e)); }
  };

  const remove = async (r: MoneyRow) => {
    if (!confirm(`Withdraw ${r.voucherNo}?`)) return;
    setActionError('');
    try { await api.delete(`/${kind}/${r.id}`); await reload(); } catch (e) { setActionError(errorMessage(e)); }
  };

  const decide = async () => {
    if (!deciding) return;
    try {
      await api.post(`/${kind}/${deciding.row.id}/${deciding.action}`, { note: note.trim() || undefined });
      setDeciding(null);
      setNote('');
      await reload();
    } catch (e) { setActionError(errorMessage(e)); setDeciding(null); }
  };

  const valid = form.description.trim().length >= 2 && Number(form.amount) > 0 && (kind === 'collections' ? form.invoiceNo.trim() !== '' : form.particular.trim().length >= 2);
  const sum = data?.summary;

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Typography variant="h5" sx={{ flexGrow: 1 }}>{cfg.title}</Typography>
        <Button variant="contained" onClick={() => openForm(null)}>{cfg.newLabel}</Button>
      </Box>
      <Typography color="text.secondary">{cfg.blurb}</Typography>

      {sum && (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}>
          {(['PENDING', 'APPROVED', 'CLOSED'] as MoneyStatus[]).map((s) => (
            <Card key={s} onClick={() => setStatus(status === s ? '' : s)} sx={{ cursor: 'pointer', borderColor: status === s ? 'primary.main' : undefined, '&:hover': { borderColor: 'primary.main' } }}>
              <CardContent>
                <Typography variant="body2" color="text.secondary">{STATUS_LABEL[s]}</Typography>
                <Typography variant="h5" fontWeight={700} color={s === 'PENDING' && sum[s].count ? 'warning.main' : undefined}>{fmtMoney(sum[s].amount)}</Typography>
                <Typography variant="body2" color="text.secondary">{sum[s].count} {sum[s].count === 1 ? 'entry' : 'entries'}</Typography>
              </CardContent>
            </Card>
          ))}
        </Box>
      )}

      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        <TextField label="Search" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ minWidth: 220 }} />
        <TextField select label="Status" value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 190 }}>
          <MenuItem value="">All</MenuItem>
          {(['PENDING', 'APPROVED', 'CLOSED'] as MoneyStatus[]).map((s) => <MenuItem key={s} value={s}>{STATUS_LABEL[s]}</MenuItem>)}
        </TextField>
        <TextField select label="Amount type" value={type} onChange={(e) => setType(e.target.value)} sx={{ minWidth: 150 }}>
          <MenuItem value="">GST and Job</MenuItem>
          <MenuItem value="GST">GST amount</MenuItem>
          <MenuItem value="JOB">Job amount</MenuItem>
        </TextField>
        {approver && (
          <TextField select label="Engineer" value={staffId} onChange={(e) => setStaffId(e.target.value)} sx={{ minWidth: 180 }}>
            <MenuItem value="">Everyone</MenuItem>
            {staff?.items.filter((u) => u.role !== 'CUSTOMER').map((u) => <MenuItem key={u.id} value={u.id}>{u.name}</MenuItem>)}
          </TextField>
        )}
        <TextField type="date" label="From" value={from} onChange={(e) => setFrom(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField type="date" label="To" value={to} onChange={(e) => setTo(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
      </Box>
      {(error || actionError) && <Alert severity="error" onClose={() => setActionError('')}>{error || actionError}</Alert>}

      <Card sx={{ overflowX: 'auto' }}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Voucher</TableCell><TableCell>Date</TableCell>{approver && <TableCell>By</TableCell>}
              <TableCell>{kind === 'collections' ? 'Details' : 'Particular'}</TableCell>
              <TableCell>Type</TableCell><TableCell>Paid by</TableCell><TableCell align="right">Amount</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {data?.items.map((r) => {
              const mine = r.staff.id === user?.id;
              return (
                <TableRow key={r.id} hover>
                  <TableCell sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{r.voucherNo}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDate(r.collectedAt ?? r.spentAt)}</TableCell>
                  {approver && <TableCell>{r.staff.name}</TableCell>}
                  <TableCell sx={{ maxWidth: 320 }}>
                    <b>{kind === 'collections' ? r.description : r.particular}</b>
                    {kind === 'reimbursements' && <Typography variant="body2">{r.description}</Typography>}
                    <Typography variant="caption" color="text.secondary" display="block">
                      {kind === 'collections' && <>Invoice / bill {r.invoiceNo}{r.customer ? ` · ${r.customer.name}` : ''}</>}
                      {r.narration && <>{r.narration}</>}
                      {r.ticket && <> · <RouterLink to={`/tickets/${r.ticket.id}`}>{r.ticket.ticketNo}</RouterLink></>}
                    </Typography>
                  </TableCell>
                  <TableCell>{TYPE_LABEL[r.amountType]}</TableCell>
                  <TableCell>{modeLabel(r.paymentMode)}</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{fmtMoney(r.amount)}</TableCell>
                  <TableCell>
                    <Chip size="small" color={STATUS_COLOR[r.status]} label={STATUS_LABEL[r.status]} />
                    {(r.decidedBy || r.decisionNote) && (
                      <Typography variant="caption" color="text.secondary" display="block">{r.decidedBy ? `${r.decidedBy.name}${r.decidedAt ? `, ${fmtDate(r.decidedAt)}` : ''}` : ''}{r.decisionNote ? `: ${r.decisionNote}` : ''}</Typography>
                    )}
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {mine && r.status === 'PENDING' && (
                      <>
                        <Tooltip title="Correct"><IconButton size="small" onClick={() => openForm(r)}><EditIcon fontSize="small" /></IconButton></Tooltip>
                        <Tooltip title="Withdraw"><IconButton size="small" color="error" onClick={() => remove(r)}><DeleteIcon fontSize="small" /></IconButton></Tooltip>
                      </>
                    )}
                    {approver && r.status === 'PENDING' && (
                      <Button size="small" onClick={() => { setNote(''); setDeciding({ row: r, action: 'approve' }); }}>Approve</Button>
                    )}
                    {approver && (r.status === 'PENDING' || r.status === 'APPROVED') && (
                      <Button size="small" color="success" onClick={() => { setNote(''); setDeciding({ row: r, action: 'close' }); }}>Close</Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
            {data?.items.length === 0 && <TableRow><TableCell colSpan={approver ? 9 : 8} align="center" sx={{ py: 4 }}>Nothing here yet</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Pager pager={pager} total={data?.total ?? 0} />
      </Card>

      <Dialog open={editing !== undefined} onClose={() => setEditing(undefined)} fullWidth maxWidth="sm">
        <DialogTitle>{editing ? `Correct ${editing.voucherNo}` : cfg.newLabel}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {formError && <Alert severity="error">{formError}</Alert>}
          <TextField label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} multiline minRows={2} autoFocus />
          {kind === 'collections' ? (
            <TextField label="Invoice / bill number" value={form.invoiceNo} onChange={(e) => setForm({ ...form, invoiceNo: e.target.value })} helperText="The invoice or bill this money is against" />
          ) : (
            <TextField label="Particular" value={form.particular} onChange={(e) => setForm({ ...form, particular: e.target.value })} helperText="What was bought or paid for, e.g. courier charges, auto fare" />
          )}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <TextField type="number" label="Amount (₹)" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            <TextField type="date" label={cfg.dateLabel} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField select label="Payment type" value={form.paymentMode} onChange={(e) => setForm({ ...form, paymentMode: e.target.value as PaymentMode })}>
              {MODE_OPTIONS.map((m) => <MenuItem key={m.value} value={m.value}>{m.label}</MenuItem>)}
            </TextField>
            <TextField select label="Amount type" value={form.amountType} onChange={(e) => setForm({ ...form, amountType: e.target.value as MoneyType })}>
              <MenuItem value="GST">GST amount</MenuItem>
              <MenuItem value="JOB">Job amount</MenuItem>
            </TextField>
          </Box>
          {kind === 'reimbursements' && <TextField label="Narration" value={form.narration} onChange={(e) => setForm({ ...form, narration: e.target.value })} multiline minRows={2} />}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditing(undefined)}>Cancel</Button>
          <Button variant="contained" disabled={!valid} onClick={save}>{editing ? 'Save changes' : 'Submit'}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!deciding} onClose={() => setDeciding(null)} fullWidth maxWidth="xs">
        <DialogTitle>{deciding ? `${deciding.action === 'approve' ? 'Approve' : 'Close'} ${deciding.row.voucherNo}` : ''}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {deciding && (
            <Typography variant="body2" color="text.secondary">
              {fmtMoney(deciding.row.amount)} · {deciding.row.staff.name}.{' '}
              {deciding.action === 'approve' && 'Approved means you have checked it is right. You can close it later once it is settled.'}
              {deciding.action === 'close' && (kind === 'collections' ? 'Close it once the money has been handed in.' : 'Close it once the person has been paid.')}
            </Typography>
          )}
          <TextField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeciding(null)}>Cancel</Button>
          <Button variant="contained" color={deciding?.action === 'close' ? 'success' : 'primary'}
            onClick={decide}>
            {deciding?.action === 'approve' ? 'Approve' : 'Close'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export const CollectionsPage = () => <MoneyList kind="collections" />;
export const ReimbursementsPage = () => <MoneyList kind="reimbursements" />;
