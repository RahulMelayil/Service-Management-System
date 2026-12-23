import { useState } from 'react';
import { Alert, Box, Card, CardContent, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import dayjs from 'dayjs';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { Pager } from './Pager';
import type { DashboardSummary, ProfitOverview } from '../api/types';
import { fmtMoney } from '../utils/format';

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
const short = (v: number) => `${v < 0 ? '−' : ''}₹${compact.format(Math.abs(v))}`;
const pct = (v: number | null) => (v === null ? '—' : `${v}%`);
const money = (v: number) => (v < 0 ? `−${fmtMoney(-v)}` : fmtMoney(v));
const tone = (v: number) => (v < 0 ? 'error.main' : v > 0 ? 'success.main' : undefined);

function Tile({ title, value, sub, color }: { title: string; value: string; sub?: string; color?: string }) {
  return (
    <Card>
      <CardContent>
        <Typography variant="body2" color="text.secondary">{title}</Typography>
        <Typography variant="h4" fontWeight={600} color={color}>{value}</Typography>
        {sub && <Typography variant="body2" color="text.secondary">{sub}</Typography>}
      </CardContent>
    </Card>
  );
}

/** Cost and income side by side for each month, with a marker for the profit. */
function Bars({ rows }: { rows: ProfitOverview['rows'] }) {
  const max = Math.max(...rows.flatMap((r) => [r.income, r.cost]), 1);
  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 1, height: 170, mb: 1 }}>
      {rows.map((r) => (
        <Tooltip key={r.month} title={`${dayjs(r.month + '-01').format('MMMM YYYY')}: income ${money(r.income)}, cost ${money(r.cost)}, profit ${money(r.profit)} (${pct(r.margin)})`}>
          <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
            <Typography variant="caption" fontWeight={600} sx={{ mb: 0.25, color: tone(r.profit) }}>{r.jobs ? short(r.profit) : '–'}</Typography>
            <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: '3px', width: '100%', maxWidth: 64, height: '75%' }}>
              <Box sx={{ flex: 1, height: `${(r.income / max) * 100}%`, minHeight: r.income ? 2 : 0, bgcolor: 'primary.main', borderRadius: '3px 3px 0 0' }} />
              <Box sx={{ flex: 1, height: `${(r.cost / max) * 100}%`, minHeight: r.cost ? 2 : 0, bgcolor: 'secondary.main', borderRadius: '3px 3px 0 0' }} />
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>{dayjs(r.month + '-01').format(rows.length > 6 ? 'MMM YY' : 'MMM')}</Typography>
          </Box>
        </Tooltip>
      ))}
    </Box>
  );
}

/** This month's service income, cost and profit, then the month-by-month table. */
export function ProfitInsights({ tiles }: { tiles?: DashboardSummary['profit'] }) {
  const [months, setMonths] = useState(6);
  const pager = usePager();
  const { data, error } = useFetch<ProfitOverview>(`/dashboard/profit?months=${months}`);

  // the tiles: this month by default, or any of the last 12 months, or a whole year
  const [pick, setPick] = useState('current');
  const now = dayjs();
  const pickOptions = [
    { value: 'current', label: 'This month' },
    ...Array.from({ length: 12 }, (_, i) => now.subtract(i + 1, 'month')).map((d) => ({ value: `m:${d.format('YYYY-MM')}`, label: d.format('MMMM YYYY') })),
    ...[0, 1, 2].map((i) => ({ value: `y:${now.year() - i}`, label: i === 0 ? `This year (${now.year()})` : `Year ${now.year() - i}` })),
  ];
  const pickYear = pick === 'current' ? null : Number(pick.startsWith('y:') ? pick.slice(2) : pick.slice(2, 6));
  const { data: yearData, error: pickError } = useFetch<ProfitOverview>(pickYear ? `/dashboard/profit?year=${pickYear}` : null);
  const shown = (() => {
    if (pick === 'current') {
      return tiles ? { title: dayjs(tiles.month + '-01').format('MMMM YYYY'), jobs: tiles.jobs, income: tiles.income, cost: tiles.cost, profit: tiles.profit, margin: tiles.margin,
        prev: tiles.previous ? { label: 'last month', profit: tiles.previous.profit, margin: tiles.previous.margin } : null } : null;
    }
    if (!yearData) return null;
    if (pick.startsWith('y:')) {
      const t = yearData.totals;
      return { title: String(pickYear), jobs: t.jobs, income: t.income, cost: t.cost, profit: t.profit, margin: t.margin, prev: null };
    }
    const m = pick.slice(2);
    const i = yearData.rows.findIndex((r) => r.month === m);
    const r = yearData.rows[i];
    if (!r) return null;
    const before = i > 0 ? yearData.rows[i - 1] : null;
    return { title: dayjs(m + '-01').format('MMMM YYYY'), jobs: r.jobs, income: r.income, cost: r.cost, profit: r.profit, margin: r.margin,
      prev: before ? { label: dayjs(before.month + '-01').format('MMM'), profit: before.profit, margin: before.margin } : null };
  })();
  // newest month first in the table
  const rows = data ? [...data.rows].reverse() : [];
  const pageRows = rows.slice(pager.page * pager.limit, (pager.page + 1) * pager.limit);

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {shown && (
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 1 }}>
            <Typography variant="h6" sx={{ flexGrow: 1 }}>Profit: {shown.title}</Typography>
            <TextField size="small" select value={pick} onChange={(e) => setPick(e.target.value)} sx={{ minWidth: 190 }}>
              {pickOptions.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
            </TextField>
          </Box>
          {pickError && <Alert severity="error">{pickError}</Alert>}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
            <Tile title="Income" value={fmtMoney(shown.income)} sub={`${shown.jobs} job${shown.jobs === 1 ? '' : 's'} closed`} />
            <Tile title="Cost of service" value={fmtMoney(shown.cost)} sub="entered when closing requests" />
            <Tile title="Profit" value={money(shown.profit)} color={tone(shown.profit)} sub={shown.prev ? `${shown.prev.label} ${money(shown.prev.profit)}` : undefined} />
            <Tile title="Margin" value={pct(shown.margin)} color={shown.margin === null ? undefined : tone(shown.margin)}
              sub={shown.prev ? `${shown.prev.label} ${pct(shown.prev.margin)}` : 'profit as % of income'} />
          </Box>
        </Box>
      )}

      <Card>
        <CardContent>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 1 }}>
            <Typography variant="h6" sx={{ flexGrow: 1 }}>Monthly service income, cost and profit</Typography>
            <TextField size="small" select value={months} onChange={(e) => { setMonths(Number(e.target.value)); pager.reset(); }} sx={{ minWidth: 140 }}>
              {[3, 6, 12, 24].map((m) => <MenuItem key={m} value={m}>Last {m} months</MenuItem>)}
            </TextField>
          </Box>
          {error && <Alert severity="error">{error}</Alert>}
          {data && (
            <>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Over this period: income <b>{fmtMoney(data.totals.income)}</b> ({data.totals.jobs} jobs closed), cost of service <b>{fmtMoney(data.totals.cost)}</b>,
                profit <b style={{ color: data.totals.profit < 0 ? '#c62828' : '#2e7d32' }}>{money(data.totals.profit)}</b>, margin <b>{pct(data.totals.margin)}</b>
                {data.bestMonth ? `. Best month: ${dayjs(data.bestMonth.month + '-01').format('MMMM YYYY')} (${money(data.bestMonth.profit)})` : ''}.
              </Typography>
              <Bars rows={data.rows} />
              <Box sx={{ display: 'flex', gap: 2, mb: 2, fontSize: 12, color: 'text.secondary' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><Box sx={{ width: 10, height: 10, bgcolor: 'primary.main' }} /> Income</Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><Box sx={{ width: 10, height: 10, bgcolor: 'secondary.main' }} /> Cost</Box>
                <span>The figure above each pair is the month's profit.</span>
              </Box>

              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Month</TableCell>
                      <TableCell align="right">Jobs closed</TableCell><TableCell align="right">Income</TableCell>
                      <TableCell align="right">Cost of service</TableCell>
                      <TableCell align="right">Profit</TableCell><TableCell align="right">Margin</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pageRows.map((r) => (
                      <TableRow key={r.month}>
                        <TableCell sx={{ fontWeight: 600 }}>{dayjs(r.month + '-01').format('MMMM YYYY')}</TableCell>
                        <TableCell align="right">{r.jobs}</TableCell>
                        <TableCell align="right">{fmtMoney(r.income)}</TableCell>
                        <TableCell align="right">{fmtMoney(r.cost)}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600, color: tone(r.profit) }}>{money(r.profit)}</TableCell>
                        <TableCell align="right" sx={{ color: r.margin === null ? undefined : tone(r.margin) }}>{pct(r.margin)}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow sx={{ '& td': { fontWeight: 700 } }}>
                      <TableCell>Total</TableCell>
                      <TableCell align="right">{data.totals.jobs}</TableCell>
                      <TableCell align="right">{fmtMoney(data.totals.income)}</TableCell>
                      <TableCell align="right">{fmtMoney(data.totals.cost)}</TableCell>
                      <TableCell align="right" sx={{ color: tone(data.totals.profit) }}>{money(data.totals.profit)}</TableCell>
                      <TableCell align="right">{pct(data.totals.margin)}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </Box>
              <Pager pager={pager} total={rows.length} />
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                Income is the bill amount and cost is the cost of the service, both entered when a request is closed, counted in the month it was closed. Dealer purchases and stock are not included. Profit is income less cost and margin is profit as a percentage of income. Requests closed before these figures were recorded are left out.
              </Typography>
            </>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
