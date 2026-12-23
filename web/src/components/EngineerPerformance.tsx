import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Alert, Box, Card, CardContent, Chip, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import dayjs from 'dayjs';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { Pager } from './Pager';
import type { EngineerPerformance as Perf } from '../api/types';

const PERIODS = [
  { months: 1, label: 'This month' },
  { months: 3, label: 'Last 3 months' },
  { months: 6, label: 'Last 6 months' },
  { months: 12, label: 'Last 12 months' },
];

const hours = (h: number | null) => (h === null ? '—' : h < 48 ? `${h} h` : `${Math.round((h / 24) * 10) / 10} d`);

/** Calls assigned, attended, closed and pending for each engineer. */
export function EngineerPerformance() {
  const [months, setMonths] = useState(1);
  const pager = usePager();
  const { data, error } = useFetch<Perf>(`/dashboard/engineer-performance?months=${months}`);
  const rows = data?.rows ?? [];
  const pageRows = rows.slice(pager.page * pager.limit, (pager.page + 1) * pager.limit);
  const solo = rows.length === 1 && data?.totals.assigned !== undefined && rows.length === 1; // an engineer viewing only themselves

  return (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 1 }}>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>Engineer performance</Typography>
          <TextField size="small" select value={months} onChange={(e) => { setMonths(Number(e.target.value)); pager.reset(); }} sx={{ minWidth: 150 }}>
            {PERIODS.map((p) => <MenuItem key={p.months} value={p.months}>{p.label}</MenuItem>)}
          </TextField>
        </Box>
        {error && <Alert severity="error">{error}</Alert>}
        {data && (
          <>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Since {dayjs(data.since).format('D MMM YYYY')}: <b>{data.totals.assigned}</b> calls assigned, <b>{data.totals.attended}</b> attended, <b>{data.totals.closed}</b> closed.
              Pending right now: <b>{data.totals.pending}</b>{data.totals.overdue ? ` (${data.totals.overdue} past SLA)` : ''}.
            </Typography>
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Engineer</TableCell>
                    <TableCell align="right">Assigned</TableCell>
                    <TableCell align="right">Attended</TableCell>
                    <TableCell align="right">Closed</TableCell>
                    <TableCell align="right">Pending now</TableCell>
                    <TableCell align="right">Avg time to close</TableCell>
                    <TableCell align="right">Closed in SLA</TableCell>
                    <TableCell align="right">Rating</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pageRows.map((r) => (
                    <TableRow key={r.id} hover>
                      <TableCell sx={{ fontWeight: 600 }}>
                        <RouterLink to={`/tickets?assignedToId=${r.id}`}>{r.name}</RouterLink>
                        {!r.active && <Chip size="small" label="inactive" sx={{ ml: 1 }} />}
                      </TableCell>
                      <TableCell align="right">{r.assigned}</TableCell>
                      <TableCell align="right">{r.attended}</TableCell>
                      <TableCell align="right" sx={{ color: r.closed ? 'success.main' : undefined, fontWeight: 600 }}>{r.closed}</TableCell>
                      <TableCell align="right">
                        {r.pending ? <RouterLink to={`/tickets?assignedToId=${r.id}&bucket=open`}>{r.pending}</RouterLink> : 0}
                        {r.overdue > 0 && <Chip size="small" color="error" label={`${r.overdue} late`} sx={{ ml: 0.5 }} />}
                      </TableCell>
                      <TableCell align="right">{hours(r.avgHoursToClose)}</TableCell>
                      <TableCell align="right" sx={{ color: r.slaMetPct !== null && r.slaMetPct < 70 ? 'warning.main' : undefined }}>{r.slaMetPct === null ? '—' : `${r.slaMetPct}%`}</TableCell>
                      <TableCell align="right">{r.rating === null ? '—' : `${r.rating} ★ (${r.rated})`}</TableCell>
                    </TableRow>
                  ))}
                  {rows.length === 0 && <TableRow><TableCell colSpan={8} align="center" sx={{ py: 3 }}>No engineers found</TableCell></TableRow>}
                  {rows.length > 1 && (
                    <TableRow sx={{ '& td': { fontWeight: 700 } }}>
                      <TableCell>All engineers</TableCell>
                      <TableCell align="right">{data.totals.assigned}</TableCell>
                      <TableCell align="right">{data.totals.attended}</TableCell>
                      <TableCell align="right">{data.totals.closed}</TableCell>
                      <TableCell align="right">{data.totals.pending}</TableCell>
                      <TableCell colSpan={3} />
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </Box>
            <Pager pager={pager} total={rows.length} />
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              <b>Assigned</b>: calls given to the engineer in the period. <b>Attended</b>: of those, work started or finished. <b>Closed</b>: calls the engineer closed in the period
              (whenever they were assigned). <b>Pending now</b>: calls still open with them today, whatever the period. Time to close runs from assignment to closing; SLA and ratings cover calls closed in the period.
              {solo ? ' You are seeing your own figures only.' : ''}
            </Typography>
          </>
        )}
      </CardContent>
    </Card>
  );
}
