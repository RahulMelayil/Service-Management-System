import { useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';
import dayjs from 'dayjs';
import {
  Alert, Box, Button, Card, CardContent, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, TextField, Typography,
} from '@mui/material';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { useAuth } from '../auth/AuthContext';
import type { EstimateDetail } from '../api/types';
import { fmtDate, fmtDateTime, label } from '../utils/format';
import { DocumentView } from '../components/DocumentView';
import { ESTIMATE_COLOR } from './EstimatesPage';

const LOST_REASONS = ['Price too high', 'Went with another vendor', 'Project postponed or cancelled', 'No response from customer', 'Other'];

export default function EstimateDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { hasRole } = useAuth();
  const { data: e, setData, error } = useFetch<EstimateDetail>(`/estimates/${id}`);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<'followUp' | 'lost' | null>(null);
  const [note, setNote] = useState('');
  const [next, setNext] = useState(dayjs().add(3, 'day').format('YYYY-MM-DD'));
  const [noNext, setNoNext] = useState(false);
  const [reason, setReason] = useState(LOST_REASONS[0]);
  const [reasonText, setReasonText] = useState('');

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!e) return <Typography>Loading…</Typography>;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr('');
    try { await fn(); } catch (x) { setErr(errorMessage(x)); } finally { setBusy(false); }
  };

  const convert = () => run(async () => {
    if (!confirm(`Create a job card from ${e.estimateNo}?`)) return;
    const { data } = await api.post<{ id: string }>(`/estimates/${e.id}/convert`);
    navigate(`/invoices/${data.id}`);
  });
  const cancel = () => run(async () => {
    if (!confirm(`Cancel ${e.estimateNo}?`)) return;
    const { data } = await api.post<EstimateDetail>(`/estimates/${e.id}/cancel`);
    setData(data);
  });
  const remove = () => run(async () => {
    if (!confirm(`Delete ${e.estimateNo}? This cannot be undone.`)) return;
    await api.delete(`/estimates/${e.id}`);
    navigate('/estimates', { replace: true });
  });
  const reopen = () => run(async () => {
    const { data } = await api.post<EstimateDetail>(`/estimates/${e.id}/reopen`);
    setData(data);
  });
  const logFollowUp = () => run(async () => {
    const { data } = await api.post<EstimateDetail>(`/estimates/${e.id}/follow-ups`, { note: note.trim(), nextFollowUpAt: noNext ? null : next });
    setData(data);
    setDialog(null);
    setNote('');
  });
  const closeLost = () => run(async () => {
    const text = reason === 'Other' ? reasonText.trim() : reason + (reasonText.trim() ? `: ${reasonText.trim()}` : '');
    const { data } = await api.post<EstimateDetail>(`/estimates/${e.id}/close-lost`, { reason: text });
    setData(data);
    setDialog(null);
    setReasonText('');
  });

  const open = e.status === 'OPEN';
  const statusLabel = e.status === 'LOST' ? 'Not converted' : label(e.status);

  return (
    <Box sx={{ display: 'grid', gap: 2, maxWidth: 940 }}>
      <Box className="no-print" sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
        <Button variant="contained" onClick={() => window.print()}>Print / Save PDF</Button>
        {e.canEdit && <Button variant="outlined" component={RouterLink} to={`/estimates/${e.id}/edit`}>Edit</Button>}
        {open && <Button variant="outlined" color="success" disabled={busy} onClick={convert}>Convert to job card</Button>}
        {open && <Button disabled={busy} onClick={cancel}>Cancel estimate</Button>}
        {hasRole('SUPER_ADMIN') && e.status !== 'CONVERTED' && <Button color="error" disabled={busy} onClick={remove}>Delete</Button>}
        <Chip size="small" color={ESTIMATE_COLOR[e.status]} label={statusLabel} />
        {e.invoice && <Button size="small" component={RouterLink} to={`/invoices/${e.invoice.id}`}>Job card {e.invoice.invoiceNo}</Button>}
      </Box>
      {err && <Alert className="no-print" severity="error" onClose={() => setErr('')}>{err}</Alert>}

      <Card className="no-print">
        <CardContent sx={{ display: 'grid', gap: 1.5 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <Typography variant="h6" sx={{ flexGrow: 1 }}>Follow-up</Typography>
            {open && <Button size="small" variant="outlined" onClick={() => { setNote(''); setNext(dayjs().add(3, 'day').format('YYYY-MM-DD')); setNoNext(false); setDialog('followUp'); }}>Log follow-up</Button>}
            {open && <Button size="small" color="warning" onClick={() => { setReason(LOST_REASONS[0]); setReasonText(''); setDialog('lost'); }}>Close: not converted</Button>}
            {e.status === 'LOST' && <Button size="small" variant="outlined" disabled={busy} onClick={reopen}>Reopen follow-up</Button>}
          </Box>

          {open && e.followUpDue && <Alert severity="error">Follow-up was due on {fmtDate(e.nextFollowUpAt)}. Contact the customer and log the outcome.</Alert>}
          {open && !e.followUpDue && e.nextFollowUpAt && <Typography variant="body2">Next follow-up: <b>{fmtDate(e.nextFollowUpAt)}</b></Typography>}
          {open && !e.nextFollowUpAt && <Typography variant="body2" color="text.secondary">No further follow-up is scheduled, so no reminder will be sent. Log a follow-up to set a date, or close it as not converted.</Typography>}
          {e.status === 'LOST' && <Alert severity="warning">Closed without an order{e.closedAt ? ` on ${fmtDate(e.closedAt)}` : ''}. Reason: {e.lostReason ?? 'not recorded'}</Alert>}
          {e.status === 'CONVERTED' && <Alert severity="success">Converted to job card {e.invoice?.invoiceNo ?? ''}{e.closedAt ? ` on ${fmtDate(e.closedAt)}` : ''}.</Alert>}

          {e.followUps.length === 0 && <Typography variant="body2" color="text.secondary">No follow-ups logged yet.</Typography>}
          {e.followUps.map((f) => (
            <Box key={f.id} sx={{ borderLeft: '3px solid', borderColor: 'primary.light', pl: 1.5 }}>
              <Typography variant="body2">{f.note}</Typography>
              <Typography variant="caption" color="text.secondary">
                {fmtDateTime(f.contactedAt)} · {f.createdBy.name}{f.nextFollowUpAt ? ` · next follow-up ${fmtDate(f.nextFollowUpAt)}` : ''}
              </Typography>
            </Box>
          ))}
        </CardContent>
      </Card>

      <DocumentView
        doc={{
          title: 'Estimate',
          noLabel: 'Estimate No.',
          section: e.section ? `${e.section.name}${e.section.inchargeName ? ` (Incharge: ${e.section.inchargeName})` : ''}` : undefined,
          number: e.estimateNo,
          date: e.estimateDate,
          extraDetails: e.validUntil ? [{ label: 'Valid until', value: fmtDate(e.validUntil) }] : [],
          placeOfSupply: e.placeOfSupply,
          isInterState: e.isInterState,
          company: e.company,
          customer: e.customer,
          branch: e.customerBranch,
          items: e.items,
          subtotal: e.subtotal,
          roundOff: e.roundOff,
          total: e.total,
          stamp: e.status === 'CONVERTED' ? { text: 'Converted', tone: 'success' } : e.status === 'CANCELLED' ? { text: 'Cancelled', tone: 'error' } : e.status === 'LOST' ? { text: 'Closed', tone: 'warning' } : undefined,
        }}
      />
      {e.notes && <Typography variant="body2">Note: {e.notes}</Typography>}

      <Dialog open={dialog === 'followUp'} onClose={() => setDialog(null)} fullWidth maxWidth="xs">
        <DialogTitle>Log a follow-up</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          <TextField label="What happened?" value={note} onChange={(x) => setNote(x.target.value)} multiline minRows={2} autoFocus
            helperText="e.g. Spoke to the purchase manager, he will confirm after the board meeting" />
          <TextField type="date" label="Follow up again on" value={next} disabled={noNext} onChange={(x) => setNext(x.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <FormControlLabel control={<Checkbox checked={noNext} onChange={(x) => setNoNext(x.target.checked)} />} label="No further follow-up for now (no reminder)" />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)}>Cancel</Button>
          <Button variant="contained" disabled={busy || note.trim().length < 2 || (!noNext && !next)} onClick={logFollowUp}>Save</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === 'lost'} onClose={() => setDialog(null)} fullWidth maxWidth="xs">
        <DialogTitle>Close follow-up: not converted</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          <Typography variant="body2" color="text.secondary">The estimate stays on record and counts as not converted in the dashboard analysis. You can reopen it later.</Typography>
          <TextField select label="Why was it not converted?" value={reason} onChange={(x) => setReason(x.target.value)}>
            {LOST_REASONS.map((r) => <MenuItem key={r} value={r}>{r}</MenuItem>)}
          </TextField>
          <TextField label={reason === 'Other' ? 'Reason' : 'More detail (optional)'} value={reasonText} onChange={(x) => setReasonText(x.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog(null)}>Cancel</Button>
          <Button variant="contained" color="warning" disabled={busy || (reason === 'Other' && reasonText.trim().length < 2)} onClick={closeLost}>Close follow-up</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
