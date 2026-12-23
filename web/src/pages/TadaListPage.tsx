import { useState } from 'react';
import { useNavigate } from 'react-router';
import dayjs from 'dayjs';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { useAuth } from '../auth/AuthContext';
import { usePager } from '../hooks/usePager';
import { Pager } from '../components/Pager';
import type { ClaimRow, ClaimStatus, Paged } from '../api/types';
import { fmtDate, fmtMoney, label } from '../utils/format';
import { CLAIM_COLOR } from './tadaColors';

export default function TadaListPage() {
  const navigate = useNavigate();
  const { user, hasRole } = useAuth();
  const [status, setStatus] = useState<string>(
    user?.role === 'SERVICE_HEAD' ? 'SUBMITTED' : user?.role === 'SALES' ? 'APPROVED' : '',
  );
  const pager = usePager();
  const { data } = useFetch<Paged<ClaimRow>>(`/tada/claims?${pager.query}${status ? `&status=${status as ClaimStatus}` : ''}`);
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(dayjs().startOf('month').format('YYYY-MM-DD'));
  const [to, setTo] = useState(dayjs().endOf('month').format('YYYY-MM-DD'));
  const [err, setErr] = useState('');
  const canCreate = hasRole('ENGINEER', 'SERVICE_HEAD') && user?.role !== 'SALES';

  const create = async () => {
    try {
      const { data: c } = await api.post('/tada/claims', { periodFrom: from, periodTo: to });
      navigate(`/tada/${c.id}`);
    } catch (e) { setErr(errorMessage(e)); }
  };

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <Typography variant="h5" fontWeight={600} sx={{ flexGrow: 1 }}>TA/DA claims</Typography>
        {canCreate && <Button variant="contained" onClick={() => setOpen(true)}>New claim</Button>}
      </Box>
      <TextField size="small" select label="Status" value={status} onChange={(e) => { setStatus(e.target.value); pager.reset(); }} sx={{ maxWidth: 200 }}>
        <MenuItem value="">All</MenuItem>
        {Object.keys(CLAIM_COLOR).map((s) => <MenuItem key={s} value={s}>{label(s)}</MenuItem>)}
      </TextField>
      <Card sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead><TableRow><TableCell>Claim</TableCell><TableCell>Staff</TableCell><TableCell>Period</TableCell><TableCell align="right">Claimed</TableCell><TableCell align="right">Approved</TableCell><TableCell>Status</TableCell></TableRow></TableHead>
          <TableBody>
            {data?.items.map((c) => (
              <TableRow key={c.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/tada/${c.id}`)}>
                <TableCell>{c.claimNo}</TableCell><TableCell>{c.staff.name}</TableCell>
                <TableCell>{fmtDate(c.periodFrom)} – {fmtDate(c.periodTo)}</TableCell>
                <TableCell align="right">{fmtMoney(c.totalAmount)}</TableCell>
                <TableCell align="right">{c.approvedAmount ? fmtMoney(c.approvedAmount) : '—'}</TableCell>
                <TableCell><Chip size="small" color={CLAIM_COLOR[c.status]} label={label(c.status)} /></TableCell>
              </TableRow>
            ))}
            {data?.items.length === 0 && <TableRow><TableCell colSpan={6}>No claims</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Pager pager={pager} total={data?.total ?? 0} />
      </Card>
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>New TA/DA claim</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {err && <Alert severity="error">{err}</Alert>}
          <TextField type="date" label="From" value={from} onChange={(e) => setFrom(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField type="date" label="To" value={to} onChange={(e) => setTo(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        </DialogContent>
        <DialogActions><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="contained" onClick={create}>Create</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
