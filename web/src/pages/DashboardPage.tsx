import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import {
  Alert, Box, Button, Card, CardContent, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography,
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

/** Unpaid / paid / overdue job cards. Each tile opens the job card list already filtered. */
function InvoiceTiles({ data, mine, branchId }: { data: DashboardSummary; mine?: boolean; branchId?: string }) {
  const inv = data.invoices;
  if (!inv) return null;
  const to = (payment: string) => (mine ? `/my-invoices?payment=${payment}${branchId ? `&branch=${branchId}` : ''}` : `/invoices?payment=${payment}`);
  const tile = (title: string, payment: string, count: number, amount: number, tone?: 'error.main' | 'success.main' | 'warning.main', note?: string) => (
    <Card component={RouterLink} to={to(payment)} sx={{ textDecoration: 'none', color: 'inherit', '&:hover': { borderColor: 'primary.main' } }}>
      <CardContent>
        <Typography variant="body2" color="text.secondary">{title}</Typography>
        <Typography variant="h4" fontWeight={600} color={count ? tone : undefined}>{count}</Typography>
        <Typography variant="body2" color="text.secondary">{fmtMoney(amount)}{note ? ` · ${note}` : ''}</Typography>
      </CardContent>
    </Card>
  );
  return (
    <Box>
      <Typography variant="h6" sx={{ mb: 1 }}>Job cards</Typography>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}>
        {tile('Unpaid job cards', 'unpaid', inv.unpaid.count, inv.unpaid.amount, 'warning.main', inv.partial.count ? `${inv.partial.count} part-paid` : 'balance due')}
        {tile('Overdue', 'overdue', inv.overdue.count, inv.overdue.amount, 'error.main', 'past due date')}
        {tile('Paid job cards', 'paid', inv.paid.count, inv.paid.amount, 'success.main', 'received')}
      </Box>
      {!mine && !!data.blockedCustomers && (
        <Typography variant="body2" color="error" sx={{ mt: 1 }}>
          Billing is blocked for {data.blockedCustomers} customer{data.blockedCustomers > 1 ? 's' : ''} with overdue job cards.
        </Typography>
      )}
    </Box>
  );
}

/** What we owe dealers. Tiles open the purchase list already filtered. */
function PayableTiles({ data }: { data: DashboardSummary }) {
  const p = data.payables;
  if (!p) return null;
  const tile = (title: string, filter: string, count: number, amount: number, tone?: 'error.main' | 'warning.main') => (
    <Card component={RouterLink} to={`/purchases?payment=${filter}`} sx={{ textDecoration: 'none', color: 'inherit', '&:hover': { borderColor: 'primary.main' } }}>
      <CardContent>
        <Typography variant="body2" color="text.secondary">{title}</Typography>
        <Typography variant="h4" fontWeight={600} color={count ? tone : undefined}>{count}</Typography>
        <Typography variant="body2" color="text.secondary">{fmtMoney(amount)}</Typography>
      </CardContent>
    </Card>
  );
  return (
    <Box>
      <Typography variant="h6" sx={{ mb: 1 }}>Payable to dealers</Typography>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}>
        {tile('Unpaid dealer invoices', 'unpaid', p.unpaid.count, p.unpaid.amount, 'warning.main')}
        {tile('Overdue to dealers', 'overdue', p.overdue.count, p.overdue.amount, 'error.main')}
      </Box>
    </Box>
  );
}

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
const short = (v: number) => (v ? `₹${compact.format(v)}` : '–');

/** Monthly totals as bars, then a customer-by-month (or dealer-by-month) table, busiest first. */
function AnalyticsTable({ block, months, kind }: { block: AnalyticsBlock; months: string[]; kind: 'customers' | 'dealers' }) {
  const navigate = useNavigate();
  const pager = usePager();
  const max = Math.max(...Object.values(block.monthTotals), 1);
  const rows = block.rows.slice(pager.page * pager.limit, (pager.page + 1) * pager.limit);
  const noun = kind === 'customers' ? 'sales' : 'purchases';

  return (
    <>
      <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1, height: 130, mb: 1 }}>
        {months.map((m) => {
          const v = block.monthTotals[m] ?? 0;
          return (
            <Tooltip key={m} title={`${dayjs(m + '-01').format('MMMM YYYY')}: ${fmtMoney(v)}`}>
              <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
                <Typography variant="caption" sx={{ mb: 0.25 }}>{short(v)}</Typography>
                <Box sx={{ width: '100%', maxWidth: 56, height: `${Math.max((v / max) * 80, v ? 2 : 0)}%`, bgcolor: kind === 'customers' ? 'primary.main' : 'secondary.main', borderRadius: '3px 3px 0 0' }} />
                <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>{dayjs(m + '-01').format(months.length > 6 ? 'MMM YY' : 'MMM')}</Typography>
              </Box>
            </Tooltip>
          );
        })}
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        Total {noun} in this period: <b>{fmtMoney(block.grandTotal)}</b> across {block.rows.length} {kind === 'customers' ? 'customer' : 'dealer'}{block.rows.length === 1 ? '' : 's'}.
      </Typography>
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>{kind === 'customers' ? 'Customer' : 'Dealer'}</TableCell>
              {months.map((m) => <TableCell key={m} align="right">{dayjs(m + '-01').format('MMM YY')}</TableCell>)}
              <TableCell align="right">Total</TableCell>
              <TableCell align="right">Share</TableCell>
              <TableCell align="right">{kind === 'customers' ? 'Job cards' : 'Purchases'}</TableCell>
              {kind === 'customers' && <TableCell>Last billed</TableCell>}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r) => {
              const days = r.lastInvoiceAt ? dayjs().diff(dayjs(r.lastInvoiceAt), 'day') : null;
              return (
                <TableRow key={r.id} hover sx={{ cursor: kind === 'customers' ? 'pointer' : undefined }} onClick={() => kind === 'customers' && navigate(`/customers/${r.id}`)}>
                  <TableCell sx={{ fontWeight: 600 }}>{r.name}</TableCell>
                  {months.map((m) => <TableCell key={m} align="right" sx={{ color: r.months[m] ? undefined : 'text.disabled' }}>{short(r.months[m] ?? 0)}</TableCell>)}
                  <TableCell align="right" sx={{ fontWeight: 600 }}>{fmtMoney(r.total)}</TableCell>
                  <TableCell align="right">{block.grandTotal ? `${((r.total / block.grandTotal) * 100).toFixed(1)}%` : '–'}</TableCell>
                  <TableCell align="right">{r.count}</TableCell>
                  {kind === 'customers' && (
                    <TableCell sx={{ whiteSpace: 'nowrap', color: days !== null && days > 60 ? 'warning.main' : undefined }}>
                      {days === null ? '—' : days === 0 ? 'Today' : `${days} day${days > 1 ? 's' : ''} ago`}
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
            {block.rows.length === 0 && <TableRow><TableCell colSpan={months.length + 5} align="center">No {noun} in this period</TableCell></TableRow>}
            {block.rows.length > 0 && (
              <TableRow sx={{ '& td': { fontWeight: 700 } }}>
                <TableCell>All {kind}</TableCell>
                {months.map((m) => <TableCell key={m} align="right">{short(block.monthTotals[m] ?? 0)}</TableCell>)}
                <TableCell align="right">{fmtMoney(block.grandTotal)}</TableCell>
                <TableCell colSpan={kind === 'customers' ? 3 : 2} />
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Box>
      <Pager pager={pager} total={block.rows.length} />
    </>
  );
}

/** Customer-wise sales and dealer-wise purchases by month, for managers. */
function AnalyticsSection({ sales, purchases }: { sales: boolean; purchases: boolean }) {
  const [view, setView] = useState<'customers' | 'dealers'>(sales ? 'customers' : 'dealers');
  const [months, setMonths] = useState(6);
  const { data, error } = useFetch<Analytics>(`/dashboard/analytics?months=${months}`);

  return (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 2 }}>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>Monthly {view === 'customers' ? 'sales by customer' : 'purchases by dealer'}</Typography>
          {sales && purchases && (
            <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v) => v && setView(v)}>
              <ToggleButton value="customers">Sales to customers</ToggleButton>
              <ToggleButton value="dealers">Purchases from dealers</ToggleButton>
            </ToggleButtonGroup>
          )}
          <TextField size="small" select value={months} onChange={(e) => setMonths(Number(e.target.value))} sx={{ minWidth: 140 }}>
            {[3, 6, 12].map((m) => <MenuItem key={m} value={m}>Last {m} months</MenuItem>)}
          </TextField>
        </Box>
        {error && <Alert severity="error">{error}</Alert>}
        {data && data[view] && <AnalyticsTable key={view + months} block={data[view]!} months={data.months} kind={view} />}
        {view === 'customers' && data && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            Sales are job card totals, cancelled job cards excluded. A customer not billed for over 60 days is shown in orange, a prompt to get in touch.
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
      <InvoiceTiles data={data} mine branchId={branchId} />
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
          <InvoiceTiles data={data} />
          <PayableTiles data={data} />
          {data.sections.includes('profit') && <ProfitInsights tiles={data.profit} />}
          {data.estimates && <EstimateInsights tiles={data.estimates} />}
          {(data.sections.includes('analyticsSales') || data.sections.includes('analyticsPurchases')) && (
            <AnalyticsSection sales={data.sections.includes('analyticsSales')} purchases={data.sections.includes('analyticsPurchases')} />
          )}
          {data.sections.includes('engineerPerformance') && <EngineerPerformance />}
          {data.sections.includes('engineerMoney') && <EngineerMoney />}
        </>
      )}
    </Box>
  );
}
