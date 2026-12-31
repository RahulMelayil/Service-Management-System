import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import {
  Alert, Box, Button, Card, CardContent, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import dayjs from 'dayjs';
import { useFetch } from '../hooks/useFetch';
import type { Analytics, AnalyticsBlock, CustomerBranch, DashboardSummary } from '../api/types';
import { EstimateInsights } from '../components/EstimateInsights';
import { AlertsPanel } from '../components/alerts';
import { ProfitInsights } from '../components/ProfitInsights';
import { EngineerPerformance } from '../components/EngineerPerformance';
import { EngineerMoney } from '../components/EngineerMoney';
import { usePager } from '../hooks/usePager';
import { Pager } from '../components/Pager';
import { fmtDateTime, fmtMoney } from '../utils/format';
import { useAuth } from '../auth/AuthContext';
import { StatusChip } from '../components/StatusChip';

/** A figure tile. With `to` it is a link to the list behind the number. */
function Stat({ title, value, tone, to }: { title: string; value: string | number; tone?: 'error.main' | 'success.main' | 'warning.main'; to?: string }) {
  return (
    <Card {...(to ? { component: RouterLink, to, sx: { textDecoration: 'none', color: 'inherit', '&:hover': { borderColor: 'primary.main' } } } : {})}>
      <CardContent>
        <Typography variant="body2" color="text.secondary">{title}</Typography>
        <Typography variant="h4" fontWeight={600} color={tone}>{value}</Typography>
      </CardContent>
    </Card>
  );
}

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
const short = (v: number) => (v ? `₹${compact.format(v)}` : '–');

/** Monthly totals as bars, then a customer-by-month table, busiest first. */
function AnalyticsTable({ block, months }: { block: AnalyticsBlock; months: string[] }) {
  const navigate = useNavigate();
  const pager = usePager();
  const max = Math.max(...Object.values(block.monthTotals), 1);
  const rows = block.rows.slice(pager.page * pager.limit, (pager.page + 1) * pager.limit);

  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1, height: 130, mb: 1 }}>
        {months.map((m) => {
          const v = block.monthTotals[m] ?? 0;
          return (
            <Tooltip key={m} title={`${dayjs(m + '-01').format('MMMM YYYY')}: ${fmtMoney(v)}`}>
              <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
                <Typography variant="caption" sx={{ mb: 0.25 }}>{short(v)}</Typography>
                <Box sx={{ width: '100%', maxWidth: 56, height: `${Math.max((v / max) * 80, v ? 2 : 0)}%`, bgcolor: 'primary.main', borderRadius: '3px 3px 0 0' }} />
                <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>{dayjs(m + '-01').format(months.length > 6 ? 'MMM YY' : 'MMM')}</Typography>
              </Box>
            </Tooltip>
          );
        })}
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        Total sales in this period: <b>{fmtMoney(block.grandTotal)}</b> across {block.rows.length} customer{block.rows.length === 1 ? '' : 's'}.
      </Typography>
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Customer</TableCell>
              {months.map((m) => <TableCell key={m} align="right">{dayjs(m + '-01').format('MMM YY')}</TableCell>)}
              <TableCell align="right">Total</TableCell>
              <TableCell align="right">Share</TableCell>
              <TableCell align="right">Calls billed</TableCell>
              <TableCell>Last billed</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r) => {
              const days = r.lastBilledAt ? dayjs().diff(dayjs(r.lastBilledAt), 'day') : null;
              return (
                <TableRow key={r.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/customers/${r.id}`)}>
                  <TableCell sx={{ fontWeight: 600 }}>{r.name}</TableCell>
                  {months.map((m) => <TableCell key={m} align="right" sx={{ color: r.months[m] ? undefined : 'text.disabled' }}>{short(r.months[m] ?? 0)}</TableCell>)}
                  <TableCell align="right" sx={{ fontWeight: 600 }}>{fmtMoney(r.total)}</TableCell>
                  <TableCell align="right">{block.grandTotal ? `${((r.total / block.grandTotal) * 100).toFixed(1)}%` : '–'}</TableCell>
                  <TableCell align="right">{r.count}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap', color: days !== null && days > 60 ? 'warning.main' : undefined }}>
                    {days === null ? '—' : days === 0 ? 'Today' : `${days} day${days > 1 ? 's' : ''} ago`}
                  </TableCell>
                </TableRow>
              );
            })}
            {block.rows.length === 0 && <TableRow><TableCell colSpan={months.length + 5} align="center">No sales in this period</TableCell></TableRow>}
            {block.rows.length > 0 && (
              <TableRow sx={{ '& td': { fontWeight: 700 } }}>
                <TableCell>All customers</TableCell>
                {months.map((m) => <TableCell key={m} align="right">{short(block.monthTotals[m] ?? 0)}</TableCell>)}
                <TableCell align="right">{fmtMoney(block.grandTotal)}</TableCell>
                <TableCell colSpan={3} />
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Box>
      <Pager pager={pager} total={block.rows.length} />
    </>
  );
}

/** Customer-wise sales by month, for managers. */
function AnalyticsSection() {
  const [months, setMonths] = useState(6);
  const { data, error } = useFetch<Analytics>(`/dashboard/analytics?months=${months}`);

  return (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 2 }}>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>Monthly sales by customer</Typography>
          <TextField size="small" select value={months} onChange={(e) => setMonths(Number(e.target.value))} sx={{ minWidth: 140 }}>
            {[3, 6, 12].map((m) => <MenuItem key={m} value={m}>Last {m} months</MenuItem>)}
          </TextField>
        </Box>
        {error && <Alert severity="error">{error}</Alert>}
        {data?.customers && <AnalyticsTable key={months} block={data.customers} months={data.months} />}
        {data && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            Sales are the bill amounts entered when requests were closed. A customer not billed for over 60 days is shown in orange, a prompt to get in touch.
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

function CustomerDashboard({ data, branches, branchId, onBranch }: { data: DashboardSummary; branches: CustomerBranch[]; branchId: string; onBranch: (id: string) => void }) {
  const navigate = useNavigate();
  const q = branchId ? `&customerBranchId=${branchId}` : '';
  const branchName = branches.find((b) => b.id === branchId)?.name;
  return (
    <>
      {branches.length > 0 && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
          <TextField size="small" select label="Dashboard for" value={branchId} onChange={(e) => onBranch(e.target.value)} sx={{ minWidth: 240 }}>
            <MenuItem value="">All branches</MenuItem>
            {branches.map((b) => <MenuItem key={b.id} value={b.id}>{b.name}{b.isActive ? '' : ' (inactive)'}</MenuItem>)}
          </TextField>
          <Typography variant="body2" color="text.secondary">{branchName ? `Showing ${branchName} only` : 'Showing every branch together'}</Typography>
        </Box>
      )}
      {data.sections.includes('tickets') && (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}>
          <Stat title="Total requests" value={data.total ?? 0} to={`/tickets?${q.slice(1)}`} />
          <Stat title="Pending" value={data.pending ?? 0} tone={data.pending ? 'warning.main' : undefined} to={`/tickets?bucket=pending${q}`} />
          <Stat title="Closed" value={data.closed ?? 0} tone="success.main" to={`/tickets?bucket=closed${q}`} />
        </Box>
      )}
      {data.recent && <Card sx={{ overflowX: 'auto' }}>
        <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>Recent requests{branchName ? ` · ${branchName}` : ''} <Typography component="span" variant="body2" color="text.secondary">(last 5)</Typography></Typography>
          <Button size="small" component={RouterLink} to={`/tickets?${q.slice(1)}`}>View all</Button>
        </CardContent>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Ticket</TableCell>
              <TableCell>Problem</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Assigned to</TableCell>
              <TableCell>Raised</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {data.recent?.map((t) => (
              <TableRow key={t.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/tickets/${t.id}`)}>
                <TableCell sx={{ fontWeight: 600 }}>{t.ticketNo}</TableCell>
                <TableCell sx={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.problem}</TableCell>
                <TableCell><StatusChip status={t.status} /></TableCell>
                <TableCell>
                  {t.assignedTo ? (
                    <>{t.assignedTo.name}<br /><Typography variant="caption" color="text.secondary">{t.assignedTo.mobile}</Typography></>
                  ) : (
                    <Typography variant="body2" color="text.secondary">Not assigned yet</Typography>
                  )}
                </TableCell>
                <TableCell>{fmtDateTime(t.createdAt)}</TableCell>
              </TableRow>
            ))}
            {data.recent?.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} align="center" sx={{ py: 4 }}>
                  No requests yet. Raise your first request to get started.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>}
    </>
  );
}

export default function DashboardPage() {
  const { user, hasModule } = useAuth();
  const isCustomer = user?.role === 'CUSTOMER';
  const [branchId, setBranchId] = useState(''); // customers: '' means all branches
  const { data, error } = useFetch<DashboardSummary>(`/dashboard/summary${isCustomer && branchId ? `?branchId=${branchId}` : ''}`);
  const { data: branches } = useFetch<CustomerBranch[]>(isCustomer ? '/me/branches' : null);

  return (
    <Box sx={{ display: 'grid', gap: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Typography variant="h5" fontWeight={600} sx={{ flexGrow: 1 }}>Welcome, {user?.name}</Typography>
        {hasModule('newTicket') && <Button variant="contained" component={RouterLink} to="/tickets/new">New request</Button>}
      </Box>
      <AlertsPanel />
      {error && <Alert severity="error">{error}</Alert>}
      {data && isCustomer && <CustomerDashboard data={data} branches={branches ?? []} branchId={branchId} onBranch={setBranchId} />}
      {data && data.sections.length === 0 && (
        <Alert severity="info">No dashboard sections have been turned on for your role. Ask the administrator if you need to see more here.</Alert>
      )}
      {data && !isCustomer && (
        <>
          {(data.sections.includes('tickets') || data.sections.includes('collections')) && (
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
              {data.sections.includes('tickets') && user?.role !== 'ENGINEER' && <Stat title="Unassigned" value={data.unassigned ?? 0} to="/tickets?bucket=unassigned" />}
              {data.sections.includes('tickets') && <Stat title="Open calls" value={data.open ?? 0} to="/tickets?bucket=open" />}
              {data.sections.includes('tickets') && <Stat title="Overdue (SLA)" value={data.overdue ?? 0} tone={(data.overdue ?? 0) > 0 ? 'error.main' : undefined} to="/tickets?bucket=overdue" />}
              {data.sections.includes('tickets') && <Stat title="Closed this month" value={data.closedThisMonth ?? 0} tone="success.main" to="/tickets?bucket=closedThisMonth" />}
              {data.collectedToday !== undefined && <Stat title="Collected today" value={fmtMoney(data.collectedToday)} />}
              {data.collectedThisMonth !== undefined && <Stat title="Collected this month" value={fmtMoney(data.collectedThisMonth)} />}
              {data.sections.includes('tickets') && <Stat title="Payment pending" value={data.paymentPending ?? 0} tone={(data.paymentPending ?? 0) > 0 ? 'warning.main' : undefined} to="/tickets?bucket=paymentPending" />}
            </Box>
          )}
          {data.staffMoney && (
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
              <Stat title="Collected amount (this month)" value={fmtMoney(data.staffMoney.collected.amount)} to={`/collections${user?.role === 'ENGINEER' ? `?staffId=${user.id}` : ''}`} />
              <Stat title="Reimbursed amount (this month)" value={fmtMoney(data.staffMoney.reimbursed.amount)} to={`/reimbursements${user?.role === 'ENGINEER' ? `?staffId=${user.id}` : ''}`} />
            </Box>
          )}
          {data.sections.includes('profit') && <ProfitInsights tiles={data.profit} />}
          {data.estimates && <EstimateInsights tiles={data.estimates} />}
          {data.sections.includes('analyticsSales') && <AnalyticsSection />}
          {data.sections.includes('engineerPerformance') && <EngineerPerformance />}
          {data.sections.includes('engineerMoney') && <EngineerMoney />}
        </>
      )}
    </Box>
  );
}
