import { useState } from 'react';
import { useNavigate, useSearchParams, Link as RouterLink } from 'react-router';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { Pager } from '../components/Pager';
import type { Paged, TicketListItem, TicketStatus } from '../api/types';
import { PaymentTag, StatusChip } from '../components/StatusChip';
import { fmtDateTime, label } from '../utils/format';
import { SERVICE_TYPE_OPTIONS, ageOf, serviceTypeLabel } from '../utils/requests';
import { useAuth } from '../auth/AuthContext';
import type { CustomerBranch } from '../api/types';

const STATUSES: TicketStatus[] = ['NEW', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'CLOSED', 'INVOICED', 'CANCELLED'];

export default function TicketsPage() {
  const navigate = useNavigate();
  const { user, hasModule } = useAuth();
  const isCustomer = user?.role === 'CUSTOMER';
  const { data: myBranches } = useFetch<CustomerBranch[]>(isCustomer ? '/me/branches' : null);
  const [searchParams] = useSearchParams();
  // the dashboard tiles link here with ?bucket=unassigned|open|pending|overdue|closed|closedThisMonth
  const [status, setStatus] = useState(searchParams.get('bucket') ? `b:${searchParams.get('bucket')}` : '');
  const [search, setSearch] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [minAge, setMinAge] = useState(''); // open calls at least this many days old
  const [branch, setBranch] = useState(searchParams.get('customerBranchId') ?? ''); // customers pick a branch instead of a status
  const pager = usePager();

  const assignedToId = searchParams.get('assignedToId'); // the engineer performance table links here
  const params = new URLSearchParams({ page: String(pager.page + 1), limit: String(pager.limit) });
  if (assignedToId) params.set('assignedToId', assignedToId);
  if (branch) params.set('customerBranchId', branch); // a customer's branch-wise dashboard links here too
  if (status.startsWith('b:')) params.set('bucket', status.slice(2));
  else if (status) params.set('status', status);
  if (search.trim()) params.set('search', search.trim());
  if (serviceType) params.set('serviceType', serviceType);
  if (minAge) params.set('minAgeDays', minAge);

  const { data, error, loading } = useFetch<Paged<TicketListItem>>(`/tickets?${params}`);

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Typography variant="h5" fontWeight={600} sx={{ flexGrow: 1 }}>Service requests</Typography>
        {hasModule('newTicket') && (
          <Button variant="contained" component={RouterLink} to="/tickets/new">New request</Button>
        )}
      </Box>
      {assignedToId && (
        <Box><Chip color="primary" variant="outlined" label="Showing one engineer's calls" onDelete={() => navigate('/tickets')} /></Box>
      )}
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        <TextField size="small" label="Search ticket / customer / mobile" value={search} onChange={(e) => { setSearch(e.target.value); pager.reset(); }} sx={{ minWidth: 280 }} />
        {isCustomer ? (
          myBranches && myBranches.length > 0 && (
            <TextField size="small" select label="Branch" value={branch} onChange={(e) => { setBranch(e.target.value); pager.reset(); }} sx={{ minWidth: 220 }}>
              <MenuItem value="">All branches</MenuItem>
              {myBranches.map((b) => <MenuItem key={b.id} value={b.id}>{b.name}{b.isActive ? '' : ' (inactive)'}</MenuItem>)}
            </TextField>
          )
        ) : (
        <TextField size="small" select label="Status" value={status} onChange={(e) => { setStatus(e.target.value); pager.reset(); }} sx={{ minWidth: 180 }}>
          <MenuItem value="">All</MenuItem>
          <MenuItem value="b:unassigned">Unassigned (new)</MenuItem>
          <MenuItem value="b:open">Open (assigned / in progress / on hold)</MenuItem>
          <MenuItem value="b:pending">Pending (unassigned + open)</MenuItem>
          <MenuItem value="b:overdue">Overdue (past SLA)</MenuItem>
          <MenuItem value="b:closed">Closed (incl. invoiced)</MenuItem>
          <MenuItem value="b:closedThisMonth">Closed this month</MenuItem>
          <MenuItem value="b:paymentPending">Payment pending</MenuItem>
          <MenuItem value="b:handover">Handover requested</MenuItem>
          {STATUSES.map((s) => <MenuItem key={s} value={s}>{label(s)}</MenuItem>)}
        </TextField>
        )}
        <TextField size="small" select label="Type" value={serviceType} onChange={(e) => { setServiceType(e.target.value); pager.reset(); }} sx={{ minWidth: 130 }}>
          <MenuItem value="">All</MenuItem>
          {SERVICE_TYPE_OPTIONS.map((s) => <MenuItem key={s.value} value={s.value}>{s.label}</MenuItem>)}
          <MenuItem value="AMC">AMC</MenuItem>
        </TextField>
        <TextField size="small" select label="Waiting" value={minAge} onChange={(e) => { setMinAge(e.target.value); pager.reset(); }} sx={{ minWidth: 150 }}>
          <MenuItem value="">Any age</MenuItem>
          <MenuItem value="1">Open over 1 day</MenuItem>
          <MenuItem value="3">Open over 3 days</MenuItem>
          <MenuItem value="7">Open over 7 days</MenuItem>
          <MenuItem value="15">Open over 15 days</MenuItem>
        </TextField>
      </Box>
      {error && <Alert severity="error">{error}</Alert>}
      <Card sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Ticket</TableCell>
              <TableCell>Customer</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>Product / service</TableCell>
              <TableCell>Problem</TableCell>
              <TableCell>Priority</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Engineer</TableCell>
              <TableCell>Created</TableCell>
              <TableCell>Age</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {data?.items.map((t) => {
              const overdue = t.slaDueAt && new Date(t.slaDueAt) < new Date() && ['NEW', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'].includes(t.status);
              const waiting = ['NEW', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'].includes(t.status);
              const age = ageOf(t.createdAt, waiting ? null : (t.closedAt ?? t.updatedAt));
              return (
                <TableRow key={t.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/tickets/${t.id}`)}>
                  <TableCell sx={{ fontWeight: 600, color: overdue ? 'error.main' : undefined }}>{t.ticketNo}</TableCell>
                  <TableCell>
                    {t.customer.name}{t.customerBranch ? ` – ${t.customerBranch.name}` : ''}
                    <br /><Typography variant="caption" color="text.secondary">{t.section ? `${t.section.name} · ` : ''}{t.customer.mobile}</Typography>
                  </TableCell>
                  <TableCell>{serviceTypeLabel(t.serviceType)}</TableCell>
                  <TableCell sx={{ maxWidth: 200 }}>
                    {t.itemDescription ?? (t.asset ? `${t.asset.product.brand} ${t.asset.product.model}` : '—')}
                    {(t.serialNo ?? t.asset?.serialNo) && <Typography variant="caption" color="text.secondary" display="block">S/N {t.serialNo ?? t.asset?.serialNo}</Typography>}
                  </TableCell>
                  <TableCell sx={{ maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.problem}</TableCell>
                  <TableCell>{label(t.priority)}</TableCell>
                  <TableCell>
                    <StatusChip status={t.status} />
                    {t.paymentState && <div style={{ marginTop: 4 }}><PaymentTag state={t.paymentState} /></div>}
                    {!!t.handovers?.length && <Chip size="small" color="warning" variant="outlined" label="Handover?" sx={{ ml: 0.5 }} />}
                  </TableCell>
                  <TableCell>{t.assignedTo?.name ?? '—'}</TableCell>
                  <TableCell>{fmtDateTime(t.createdAt)}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: age.days >= 3 && waiting ? 600 : undefined, color: waiting && age.days >= 7 ? 'error.main' : waiting && age.days >= 3 ? 'warning.main' : undefined }}>
                    {age.label}{!waiting && <Typography component="span" variant="caption" color="text.secondary"> total</Typography>}
                  </TableCell>
                </TableRow>
              );
            })}
            {!loading && data?.items.length === 0 && (
              <TableRow><TableCell colSpan={10} align="center">No requests found</TableCell></TableRow>
            )}
          </TableBody>
        </Table>
        <Pager pager={pager} total={data?.total ?? 0} />
      </Card>
    </Box>
  );
}
