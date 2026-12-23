import { useState } from 'react';
import { useParams } from 'react-router';
import dayjs from 'dayjs';
import {
  Alert, Box, Button, Card, CardContent, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, IconButton, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import type { AxiosResponse } from 'axios';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { useAuth } from '../auth/AuthContext';
import type { ClaimDetail, VehicleType } from '../api/types';
import { fmtDate, fmtMoney, label } from '../utils/format';
import { CLAIM_COLOR } from './tadaColors';

const VEHICLES: VehicleType[] = ['TWO_WHEELER', 'FOUR_WHEELER', 'PUBLIC_TRANSPORT', 'OTHER'];

export default function TadaDetailPage() {
  const { id } = useParams();
  const { user, hasRole } = useAuth();
  const { data: c, setData, error } = useFetch<ClaimDetail>(`/tada/claims/${id}`);
  const [err, setErr] = useState('');
  const [dialog, setDialog] = useState<'' | 'line' | 'approve' | 'reject' | 'pay'>('');
  const [line, setLine] = useState({ date: dayjs().format('YYYY-MM-DD'), fromPlace: '', toPlace: '', vehicle: 'TWO_WHEELER' as VehicleType, km: '', fare: '', isOutstation: false, otherAmount: '', otherNote: '' });
  const [amount, setAmount] = useState('');
  const [remarks, setRemarks] = useState('');
  const [paymentRef, setPaymentRef] = useState('');

  const run = async (fn: () => Promise<AxiosResponse<ClaimDetail>>) => {
    setErr('');
    try { const r = await fn(); setData(r.data); setDialog(''); } catch (e) { setErr(errorMessage(e)); }
  };

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!c) return <Typography>Loading…</Typography>;
  const mine = c.staff.id === user?.id;
  const draft = mine && c.status === 'DRAFT';
  const byKm = line.vehicle === 'TWO_WHEELER' || line.vehicle === 'FOUR_WHEELER';

  return (
    <Box sx={{ display: 'grid', gap: 2, maxWidth: 1100 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Typography variant="h5" fontWeight={600}>{c.claimNo}</Typography>
        <Chip color={CLAIM_COLOR[c.status]} label={label(c.status)} />
        <Typography color="text.secondary">{c.staff.name} · {fmtDate(c.periodFrom)} – {fmtDate(c.periodTo)}</Typography>
        <Box sx={{ flexGrow: 1 }} />
        {draft && <Button onClick={() => setDialog('line')}>Add trip / expense</Button>}
        {draft && <Button variant="contained" onClick={() => run(() => api.post(`/tada/claims/${c.id}/submit`))} disabled={c.lines.length === 0}>Submit for approval</Button>}
        {mine && c.status === 'REJECTED' && <Button onClick={() => run(() => api.post(`/tada/claims/${c.id}/reopen`))}>Reopen & edit</Button>}
        {hasRole('SERVICE_HEAD') && c.status === 'SUBMITTED' && (
          <>
            <Button variant="contained" color="success" onClick={() => { setAmount(String(Number(c.totalAmount))); setDialog('approve'); }}>Approve</Button>
            <Button color="error" onClick={() => setDialog('reject')}>Reject</Button>
          </>
        )}
        {hasRole('SALES') && c.status === 'APPROVED' && <Button variant="contained" onClick={() => setDialog('pay')}>Mark paid</Button>}
      </Box>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {c.warnings.length > 0 && hasRole('SERVICE_HEAD') && <Alert severity="warning">{c.warnings.map((w) => <div key={w}>{w}</div>)}</Alert>}
      {c.remarks && <Alert severity="info">Remarks: {c.remarks}{c.approvedBy ? ` — ${c.approvedBy.name}` : ''}</Alert>}

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(5, 1fr)' } }}>
        {([['TA', c.totalTa], ['DA', c.totalDa], ['Other', c.totalOther], ['Claimed', c.totalAmount], ['Approved', c.approvedAmount ?? '—']] as [string, string][]).map(([k, v]) => (
          <Card key={k}><CardContent><Typography variant="body2" color="text.secondary">{k}</Typography><Typography variant="h6">{v === '—' ? v : fmtMoney(v)}</Typography></CardContent></Card>
        ))}
      </Box>

      <Card sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow><TableCell>Date</TableCell><TableCell>From → To</TableCell><TableCell>Mode</TableCell><TableCell align="right">Km</TableCell><TableCell align="right">TA</TableCell><TableCell align="right">DA</TableCell><TableCell align="right">Other</TableCell><TableCell>Call</TableCell><TableCell /></TableRow>
          </TableHead>
          <TableBody>
            {c.lines.map((l) => (
              <TableRow key={l.id}>
                <TableCell>{fmtDate(l.date)}</TableCell>
                <TableCell>{l.fromPlace} → {l.toPlace}{l.isOutstation ? ' (outstation)' : ''}</TableCell>
                <TableCell>{label(l.vehicle)}</TableCell>
                <TableCell align="right">{Number(l.km) || ''}</TableCell>
                <TableCell align="right">{fmtMoney(l.taAmount)}</TableCell>
                <TableCell align="right">{fmtMoney(l.daAmount)}</TableCell>
                <TableCell align="right">{Number(l.otherAmount) ? `${fmtMoney(l.otherAmount)} ${l.otherNote ?? ''}` : ''}</TableCell>
                <TableCell>{l.ticket?.ticketNo ?? ''}</TableCell>
                <TableCell>{draft && <IconButton size="small" onClick={() => run(() => api.delete(`/tada/claims/${c.id}/lines/${l.id}`))}><DeleteIcon fontSize="small" /></IconButton>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={dialog === 'line'} onClose={() => setDialog('')} fullWidth maxWidth="sm">
        <DialogTitle>Add trip / expense</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          <TextField type="date" label="Date" value={line.date} onChange={(e) => setLine({ ...line, date: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
            <TextField label="From" value={line.fromPlace} onChange={(e) => setLine({ ...line, fromPlace: e.target.value })} />
            <TextField label="To" value={line.toPlace} onChange={(e) => setLine({ ...line, toPlace: e.target.value })} />
          </Box>
          <TextField select label="Mode" value={line.vehicle} onChange={(e) => setLine({ ...line, vehicle: e.target.value as VehicleType })}>
            {VEHICLES.map((v) => <MenuItem key={v} value={v}>{label(v)}</MenuItem>)}
          </TextField>
          {byKm
            ? <TextField type="number" label="Distance (km)" value={line.km} onChange={(e) => setLine({ ...line, km: e.target.value })} />
            : <TextField type="number" label="Fare paid (₹)" value={line.fare} onChange={(e) => setLine({ ...line, fare: e.target.value })} />}
          <FormControlLabel control={<Checkbox checked={line.isOutstation} onChange={(e) => setLine({ ...line, isOutstation: e.target.checked })} />} label="Outstation (higher DA)" />
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 2fr' }}>
            <TextField type="number" label="Other expense (₹)" value={line.otherAmount} onChange={(e) => setLine({ ...line, otherAmount: e.target.value })} />
            <TextField label="What for (parking, toll…)" value={line.otherNote} onChange={(e) => setLine({ ...line, otherNote: e.target.value })} />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog('')}>Cancel</Button>
          <Button variant="contained" disabled={!line.fromPlace || !line.toPlace}
            onClick={() => run(() => api.post(`/tada/claims/${c.id}/lines`, {
              date: line.date, fromPlace: line.fromPlace, toPlace: line.toPlace, vehicle: line.vehicle, isOutstation: line.isOutstation,
              km: byKm ? Number(line.km || 0) : undefined, fare: byKm ? undefined : Number(line.fare || 0),
              otherAmount: line.otherAmount ? Number(line.otherAmount) : undefined, otherNote: line.otherNote || undefined,
            }))}>
            Add
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === 'approve' || dialog === 'reject'} onClose={() => setDialog('')} fullWidth maxWidth="xs">
        <DialogTitle>{dialog === 'approve' ? 'Approve claim' : 'Reject claim'}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {dialog === 'approve' && <TextField type="number" label="Approved amount (₹)" value={amount} onChange={(e) => setAmount(e.target.value)} />}
          <TextField label={dialog === 'approve' ? 'Remarks (optional)' : 'Reason'} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog('')}>Cancel</Button>
          <Button variant="contained" color={dialog === 'approve' ? 'success' : 'error'}
            onClick={() => run(() => api.post(`/tada/claims/${c.id}/${dialog}`, { approvedAmount: dialog === 'approve' ? Number(amount) : undefined, remarks: remarks || undefined }))}>
            Confirm
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === 'pay'} onClose={() => setDialog('')} fullWidth maxWidth="xs">
        <DialogTitle>Mark as paid · {fmtMoney(c.approvedAmount)}</DialogTitle>
        <DialogContent sx={{ pt: '8px !important' }}>
          <TextField fullWidth label="Payment reference (bank / UPI / voucher no.)" value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog('')}>Cancel</Button>
          <Button variant="contained" disabled={paymentRef.length < 2} onClick={() => run(() => api.post(`/tada/claims/${c.id}/pay`, { paymentRef }))}>Save</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
