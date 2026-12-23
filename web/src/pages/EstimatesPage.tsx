import { useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router';
import { Box, Button, Card, Chip, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { Pager } from '../components/Pager';
import type { EstimateRow, EstimateStatus, Paged } from '../api/types';
import { fmtDate, fmtMoney, label } from '../utils/format';

export const ESTIMATE_COLOR: Record<EstimateStatus, 'info' | 'success' | 'warning' | 'default'> = { OPEN: 'info', CONVERTED: 'success', LOST: 'warning', CANCELLED: 'default' };

export default function EstimatesPage() {
  const navigate = useNavigate();
  const pager = usePager();
  const [search, setSearch] = useState('');
  const [searchParams] = useSearchParams();
  // the dashboard links here with ?status=OPEN|CONVERTED or ?followUp=due
  const [status, setStatus] = useState(searchParams.get('followUp') === 'due' ? 'FOLLOWUP' : (searchParams.get('status') ?? ''));
  const { data } = useFetch<Paged<EstimateRow>>(`/estimates?${pager.query}&search=${encodeURIComponent(search)}${status === 'FOLLOWUP' ? '&followUp=due' : status ? `&status=${status}` : ''}`);

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center' }}>
        <Typography variant="h5" fontWeight={600} sx={{ flexGrow: 1 }}>Estimates</Typography>
        <Button variant="contained" component={RouterLink} to="/estimates/new">New estimate</Button>
      </Box>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        <TextField size="small" label="Search estimate no. / customer" value={search} onChange={(e) => { setSearch(e.target.value); pager.reset(); }} />
        <TextField size="small" select label="Status" value={status} onChange={(e) => { setStatus(e.target.value); pager.reset(); }} sx={{ minWidth: 160 }}>
          <MenuItem value="">All</MenuItem>
          <MenuItem value="FOLLOWUP">Follow-up due</MenuItem>
          {(['OPEN', 'CONVERTED', 'LOST', 'CANCELLED'] as EstimateStatus[]).map((s) => <MenuItem key={s} value={s}>{s === 'LOST' ? 'Closed, not converted' : label(s)}</MenuItem>)}
        </TextField>
      </Box>
      <Card sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow><TableCell>Estimate</TableCell><TableCell>Date</TableCell><TableCell>Valid until</TableCell><TableCell>Next follow-up</TableCell><TableCell>Customer</TableCell><TableCell align="right">Total</TableCell><TableCell>Status</TableCell></TableRow>
          </TableHead>
          <TableBody>
            {data?.items.map((e) => (
              <TableRow key={e.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/estimates/${e.id}`)}>
                <TableCell sx={{ fontWeight: 600 }}>{e.estimateNo}</TableCell>
                <TableCell>{fmtDate(e.estimateDate)}</TableCell>
                <TableCell>{fmtDate(e.validUntil)}</TableCell>
                <TableCell sx={{ color: e.followUpDue ? 'error.main' : undefined, fontWeight: e.followUpDue ? 600 : undefined }}>
                  {e.status === 'OPEN' ? (e.nextFollowUpAt ? fmtDate(e.nextFollowUpAt) : 'None set') : '—'}
                </TableCell>
                <TableCell>{e.customer.name}{e.customerBranch ? <Typography component="span" variant="caption" color="text.secondary"> · {e.customerBranch.name}</Typography> : null}</TableCell>
                <TableCell align="right">{fmtMoney(e.total)}</TableCell>
                <TableCell>
                  <Chip size="small" color={ESTIMATE_COLOR[e.status]} label={e.status === 'LOST' ? 'Not converted' : label(e.status)} />
                  {e.status === 'LOST' && e.lostReason && <Typography variant="caption" color="text.secondary" display="block">{e.lostReason}</Typography>}
                  {e.invoice && <Typography component="span" variant="caption" sx={{ ml: 1 }}>{e.invoice.invoiceNo}</Typography>}
                </TableCell>
              </TableRow>
            ))}
            {data?.items.length === 0 && <TableRow><TableCell colSpan={7} align="center">No estimates found</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Pager pager={pager} total={data?.total ?? 0} />
      </Card>
    </Box>
  );
}
