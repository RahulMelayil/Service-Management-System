import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import { Alert, Box, Card, CardContent, Chip, MenuItem, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField, Tooltip, Typography } from '@mui/material';
import dayjs from 'dayjs';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { Pager } from './Pager';
import type { DashboardSummary, EstimateOverview } from '../api/types';
import { fmtDate, fmtMoney, label } from '../utils/format';

type Tone = 'error.main' | 'success.main' | 'warning.main';

function Tile({ title, value, sub, to, tone }: { title: string; value: string | number; sub?: string; to?: string; tone?: Tone }) {
  return (
    <Card {...(to ? { component: RouterLink, to, sx: { textDecoration: 'none', color: 'inherit', '&:hover': { borderColor: 'primary.main' } } } : {})}>
      <CardContent>
        <Typography variant="body2" color="text.secondary">{title}</Typography>
        <Typography variant="h4" fontWeight={600} color={tone}>{value}</Typography>
        {sub && <Typography variant="body2" color="text.secondary">{sub}</Typography>}
      </CardContent>
    </Card>
  );
}

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
const short = (v: number) => (v ? `₹${compact.format(v)}` : '–');

/** Estimates made against estimates converted, month by month. */
function MonthlyBars({ monthly }: { monthly: EstimateOverview['monthly'] }) {
  const max = Math.max(...monthly.map((m) => m.madeValue), 1);
  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1, height: 150, mb: 1 }}>
      {monthly.map((m) => (
        <Tooltip key={m.month} title={`${dayjs(m.month + '-01').format('MMMM YYYY')}: ${m.made} made (${fmtMoney(m.madeValue)}), ${m.converted} converted (${fmtMoney(m.convertedValue)}), ${m.lost} lost`}>
          <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
            <Typography variant="caption" sx={{ mb: 0.25 }}>{m.made ? `${m.converted}/${m.made}` : '–'}</Typography>
            <Box sx={{ position: 'relative', width: '100%', maxWidth: 56, height: `${Math.max((m.madeValue / max) * 78, m.madeValue ? 2 : 0)}%`, bgcolor: 'action.selected', borderRadius: '3px 3px 0 0', overflow: 'hidden' }}>
              <Box sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: m.madeValue ? `${(m.convertedValue / m.madeValue) * 100}%` : 0, bgcolor: 'success.main' }} />
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>{dayjs(m.month + '-01').format(monthly.length > 6 ? 'MMM YY' : 'MMM')}</Typography>
          </Box>
        </Tooltip>
      ))}
    </Box>
  );
}

function FollowUps({ data }: { data: EstimateOverview['followUps'] }) {
  const navigate = useNavigate();
  const pager = usePager();
  const rows = data.items.slice(pager.page * pager.limit, (pager.page + 1) * pager.limit);
  return (
    <>
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow><TableCell>Estimate</TableCell><TableCell>Customer</TableCell><TableCell align="right">Amount</TableCell><TableCell>Follow-up due</TableCell><TableCell align="right">Contacts</TableCell><TableCell>Last note</TableCell><TableCell>Owner</TableCell></TableRow>
          </TableHead>
          <TableBody>
            {rows.map((e) => (
              <TableRow key={e.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/estimates/${e.id}`)}>
                <TableCell sx={{ fontWeight: 600 }}>{e.estimateNo}</TableCell>
                <TableCell>{e.customer.name}<Typography variant="caption" color="text.secondary" display="block">{e.customer.mobile}</Typography></TableCell>
                <TableCell align="right">{fmtMoney(e.total)}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  {fmtDate(e.nextFollowUpAt)}
                  {e.daysOverdue > 0 ? <Chip size="small" color="error" label={`${e.daysOverdue}d late`} sx={{ ml: 1 }} /> : <Chip size="small" color="warning" label="Today" sx={{ ml: 1 }} />}
                </TableCell>
                <TableCell align="right">{e.followUpCount}</TableCell>
                <TableCell sx={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.lastNote ?? <Typography variant="body2" color="text.secondary">Not contacted yet</Typography>}</TableCell>
                <TableCell>{e.createdBy}</TableCell>
              </TableRow>
            ))}
            {data.items.length === 0 && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 3 }}>No follow-ups waiting. {data.upcomingCount ? `${data.upcomingCount} more due in the next 7 days.` : ''}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Box>
      <Pager pager={pager} total={data.items.length} />
    </>
  );
}

function Conversions({ rows: all }: { rows: EstimateOverview['converted'] }) {
  const navigate = useNavigate();
  const pager = usePager();
  const rows = all.slice(pager.page * pager.limit, (pager.page + 1) * pager.limit);
  return (
    <>
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow><TableCell>Estimate</TableCell><TableCell>Customer</TableCell><TableCell>Estimate date</TableCell><TableCell>Converted on</TableCell><TableCell align="right">Took</TableCell><TableCell align="right">Estimate</TableCell><TableCell>Invoice</TableCell><TableCell>Invoice status</TableCell></TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/estimates/${r.id}`)}>
                <TableCell sx={{ fontWeight: 600 }}>{r.estimateNo}</TableCell>
                <TableCell>{r.customer.name}</TableCell>
                <TableCell>{fmtDate(r.estimateDate)}</TableCell>
                <TableCell>{fmtDate(r.convertedAt)}</TableCell>
                <TableCell align="right">{r.daysToConvert === null ? '—' : r.daysToConvert === 0 ? 'Same day' : `${r.daysToConvert} d`}</TableCell>
                <TableCell align="right">{fmtMoney(r.total)}</TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>{r.invoice ? <RouterLink to={`/invoices/${r.invoice.id}`}>{r.invoice.invoiceNo}</RouterLink> : '—'}</TableCell>
                <TableCell>{r.invoice ? <Chip size="small" label={label(r.invoice.status)} color={r.invoice.status === 'PAID' ? 'success' : r.invoice.status === 'CANCELLED' ? 'default' : 'warning'} /> : '—'}</TableCell>
              </TableRow>
            ))}
            {all.length === 0 && <TableRow><TableCell colSpan={8} align="center" sx={{ py: 3 }}>No estimates converted in this period</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Box>
      <Pager pager={pager} total={all.length} />
    </>
  );
}

function ByCustomer({ rows: all }: { rows: EstimateOverview['byCustomer'] }) {
  const navigate = useNavigate();
  const pager = usePager();
  const rows = all.slice(pager.page * pager.limit, (pager.page + 1) * pager.limit);
  return (
    <>
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow><TableCell>Customer</TableCell><TableCell align="right">Estimates</TableCell><TableCell align="right">Converted</TableCell><TableCell align="right">Lost</TableCell><TableCell align="right">Open</TableCell><TableCell align="right">Quoted</TableCell><TableCell align="right">Won</TableCell><TableCell align="right">Conversion</TableCell></TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/customers/${r.id}`)}>
                <TableCell sx={{ fontWeight: 600 }}>{r.name}</TableCell>
                <TableCell align="right">{r.made}</TableCell>
                <TableCell align="right">{r.converted}</TableCell>
                <TableCell align="right">{r.lost}</TableCell>
                <TableCell align="right">{r.open}</TableCell>
                <TableCell align="right">{fmtMoney(r.madeValue)}</TableCell>
                <TableCell align="right">{fmtMoney(r.convertedValue)}</TableCell>
                <TableCell align="right" sx={{ fontWeight: 600, color: r.made >= 3 && r.rate < 25 ? 'warning.main' : undefined }}>{r.rate}%</TableCell>
              </TableRow>
            ))}
            {all.length === 0 && <TableRow><TableCell colSpan={8} align="center" sx={{ py: 3 }}>No estimates in this period</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Box>
      <Pager pager={pager} total={all.length} />
    </>
  );
}

/** Estimate tiles, then the conversion analysis behind them. */
export function EstimateInsights({ tiles }: { tiles: NonNullable<DashboardSummary['estimates']> }) {
  const [months, setMonths] = useState(6);
  const [tab, setTab] = useState(0);
  const { data, error } = useFetch<EstimateOverview>(`/dashboard/estimates?months=${months}`);
  const f = data?.funnel;

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box>
        <Typography variant="h6" sx={{ mb: 1 }}>Estimates</Typography>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
          <Tile title="Open estimates" value={tiles.open.count} sub={fmtMoney(tiles.open.amount)} to="/estimates?status=OPEN" />
          <Tile title="Follow-ups due" value={tiles.followUpsDue} tone={tiles.followUpsDue ? 'error.main' : undefined}
            sub={tiles.followUpsOverdue ? `${tiles.followUpsOverdue} overdue` : 'today and earlier'} to="/estimates?followUp=due" />
          <Tile title="Converted (6 months)" value={tiles.converted} tone="success.main" to="/estimates?status=CONVERTED" />
          <Tile title="Conversion rate (6 months)" value={`${tiles.conversionRate}%`} sub="estimates that became job cards" />
        </Box>
      </Box>

      <Card>
        <CardContent>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 1 }}>
            <Typography variant="h6" sx={{ flexGrow: 1 }}>Estimate to job card conversion</Typography>
            <TextField size="small" select value={months} onChange={(e) => { setMonths(Number(e.target.value)); setTab(0); }} sx={{ minWidth: 140 }}>
              {[3, 6, 12].map((m) => <MenuItem key={m} value={m}>Last {m} months</MenuItem>)}
            </TextField>
          </Box>
          {error && <Alert severity="error">{error}</Alert>}
          {data && f && (
            <>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                {f.made.count} estimate{f.made.count === 1 ? '' : 's'} made ({fmtMoney(f.made.amount)}): <b>{f.converted.count} converted</b> ({fmtMoney(f.converted.amount)}),
                {' '}{f.lost.count} closed as not converted, {f.open.count} still open.
                {' '}Conversion <b>{f.conversionRate}%</b> by number, <b>{f.valueRate}%</b> by value
                {f.converted.count + f.lost.count > 0 ? `; ${f.winRate}% of those decided were won` : ''}
                {f.avgDaysToConvert !== null ? `; converted in ${f.avgDaysToConvert} day${f.avgDaysToConvert === 1 ? '' : 's'} on average` : ''}.
              </Typography>
              <MonthlyBars monthly={data.monthly} />
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
                Each bar is the value quoted that month; the green part is what was converted. Above it: converted / made.
              </Typography>

              <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" sx={{ mb: 1 }}>
                <Tab label={`Follow-ups due (${data.followUps.dueCount})`} />
                <Tab label={`Conversions (${data.converted.length})`} />
                <Tab label="By customer" />
                <Tab label="Why lost" />
              </Tabs>
              {tab === 0 && <FollowUps data={data.followUps} />}
              {tab === 1 && <Conversions rows={data.converted} />}
              {tab === 2 && <ByCustomer rows={data.byCustomer} />}
              {tab === 3 && (
                <Box sx={{ display: 'grid', gap: 0.5, py: 1 }}>
                  {data.lostReasons.length === 0 && <Typography variant="body2" color="text.secondary">No estimates closed as not converted in this period.</Typography>}
                  {data.lostReasons.map((r) => (
                    <Box key={r.reason} sx={{ display: 'flex', justifyContent: 'space-between', maxWidth: 520, borderBottom: '1px solid', borderColor: 'divider', py: 0.5 }}>
                      <span>{r.reason}</span><b>{r.count}</b>
                    </Box>
                  ))}
                </Box>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
