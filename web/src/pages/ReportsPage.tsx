import { useState } from 'react';
import dayjs from 'dayjs';
import {
  Alert, Box, Button, Card, CardContent, MenuItem, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField, Typography,
} from '@mui/material';
import { downloadFile, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { Pager } from '../components/Pager';
import type { ReportColumn, ReportResult } from '../api/types';
import { fmtDate, fmtMoney, label } from '../utils/format';
import { modeLabel } from '../utils/payments';

const REPORTS = [
  { key: 'staff-performance', label: 'Staff performance', period: false },
  { key: 'calls-summary', label: 'Calls', period: true },
  { key: 'collections', label: 'Collections', period: false },
  { key: 'customer-sales-service', label: 'Customer-wise', period: true },
  { key: 'spares-consumption', label: 'Spares', period: false },
  { key: 'engineer-collections', label: 'Engineer collected amount', period: false },
  { key: 'engineer-reimbursements', label: 'Engineer reimbursement', period: false },
  { key: 'tada', label: 'TA/DA', period: false },
];

const PRESETS: Record<string, () => [string, string]> = {
  'This month': () => [dayjs().startOf('month').format('YYYY-MM-DD'), dayjs().format('YYYY-MM-DD')],
  'Last month': () => [dayjs().subtract(1, 'month').startOf('month').format('YYYY-MM-DD'), dayjs().subtract(1, 'month').endOf('month').format('YYYY-MM-DD')],
  'This week': () => [dayjs().startOf('week').format('YYYY-MM-DD'), dayjs().format('YYYY-MM-DD')],
  'This financial year': () => {
    const y = dayjs().month() >= 3 ? dayjs().year() : dayjs().year() - 1;
    return [`${y}-04-01`, dayjs().format('YYYY-MM-DD')];
  },
};

function cell(c: ReportColumn, v: unknown) {
  if (v === null || v === undefined || v === '') return '';
  if (c.type === 'money') return fmtMoney(v as number);
  if (c.type === 'date') return fmtDate(String(v));
  if (c.type === 'percent') return `${v}%`;
  return String(v);
}

const alignOf = (c: ReportColumn) => (c.type && c.type !== 'text' && c.type !== 'date' ? 'right' : 'left');

export default function ReportsPage() {
  const [tab, setTab] = useState(0);
  const [[from, to], setRange] = useState(PRESETS['This month']());
  const [period, setPeriod] = useState('month');
  const [err, setErr] = useState('');
  const r = REPORTS[tab];
  const qs = new URLSearchParams({ from, to, ...(r.period ? { period } : {}) });
  const { data, error, loading } = useFetch<ReportResult>(`/reports/${r.key}?${qs}`);
  const pager = usePager(); // the report arrives whole; the table pages it on screen (Excel always has every row)
  const rows = data?.rows ?? [];
  const pageRows = rows.slice(pager.page * pager.limit, (pager.page + 1) * pager.limit);

  const excel = async () => {
    try { await downloadFile(`/reports/${r.key}?${qs}&format=xlsx`, `${r.key}_${from}_${to}.xlsx`); }
    catch (e) { setErr(errorMessage(e)); }
  };

  const byEngineer = data?.extra?.byEngineer as { engineer: string; entries: number; gst: number; job: number; pending: number; approved: number; closed: number; total: number }[] | undefined;
  const ageing = data?.extra?.pendingAgeing as Record<string, number> | undefined;

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Typography variant="h5" fontWeight={600}>Reports</Typography>
      <Tabs value={tab} onChange={(_, v) => { setTab(v); pager.reset(); }} variant="scrollable">
        {REPORTS.map((x) => <Tab key={x.key} label={x.label} />)}
      </Tabs>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField size="small" select label="Quick range" value="" onChange={(e) => setRange(PRESETS[e.target.value]())} sx={{ minWidth: 180 }}>
          {Object.keys(PRESETS).map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}
        </TextField>
        <TextField size="small" type="date" label="From" value={from} onChange={(e) => setRange([e.target.value, to])} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField size="small" type="date" label="To" value={to} onChange={(e) => setRange([from, e.target.value])} slotProps={{ inputLabel: { shrink: true } }} />
        {r.period && (
          <TextField size="small" select label="Group by" value={period} onChange={(e) => setPeriod(e.target.value)} sx={{ minWidth: 130 }}>
            {['day', 'week', 'month', 'year'].map((p) => <MenuItem key={p} value={p}>{label(p)}</MenuItem>)}
          </TextField>
        )}
        <Button variant="outlined" onClick={excel}>Download Excel</Button>
      </Box>
      {(error || err) && <Alert severity="error">{error || err}</Alert>}

      {ageing && (
        <Alert severity="info">
          Pending calls by age: 0–2 days {ageing.d0to2} · 3–7 days {ageing.d3to7} · 8–15 days {ageing.d8to15} · over 15 days {ageing.d15plus}
        </Alert>
      )}
      {data?.extra?.byMode != null && (
        <Alert severity="info">
          By mode: {Object.entries(data.extra.byMode as Record<string, number>).map(([m, v]) => `${modeLabel(m)} ${fmtMoney(v)}`).join(' · ')}
          {' '}· Outstanding receivables: {fmtMoney(data.extra.outstanding as number)}
        </Alert>
      )}

      {byEngineer && byEngineer.length > 0 && (
        <Card sx={{ overflowX: 'auto' }}>
          <CardContent>
            <Typography variant="h6" gutterBottom>Engineer-wise totals</Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Engineer</TableCell><TableCell align="right">Entries</TableCell><TableCell align="right">GST amount</TableCell><TableCell align="right">Job amount</TableCell>
                  <TableCell align="right">Pending</TableCell><TableCell align="right">Approved</TableCell><TableCell align="right">Closed</TableCell><TableCell align="right">Total</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {byEngineer.map((e) => (
                  <TableRow key={e.engineer}>
                    <TableCell sx={{ fontWeight: 600 }}>{e.engineer}</TableCell><TableCell align="right">{e.entries}</TableCell>
                    <TableCell align="right">{fmtMoney(e.gst)}</TableCell><TableCell align="right">{fmtMoney(e.job)}</TableCell>
                    <TableCell align="right">{fmtMoney(e.pending)}</TableCell><TableCell align="right">{fmtMoney(e.approved)}</TableCell><TableCell align="right">{fmtMoney(e.closed)}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>{fmtMoney(e.total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Card sx={{ overflowX: 'auto' }}>
        <CardContent>
          {loading && <Typography>Loading…</Typography>}
          {data && (
            <Table size="small">
              <TableHead>
                <TableRow>{data.columns.map((c) => <TableCell key={c.key} align={alignOf(c)}>{c.header}</TableCell>)}</TableRow>
              </TableHead>
              <TableBody>
                {pageRows.map((row, i) => (
                  <TableRow key={i}>
                    {data.columns.map((c) => <TableCell key={c.key} align={alignOf(c)}>{cell(c, row[c.key])}</TableCell>)}
                  </TableRow>
                ))}
                {data.rows.length === 0 && <TableRow><TableCell colSpan={data.columns.length}>No data for this period</TableCell></TableRow>}
                {data.totals && data.rows.length > 0 && (
                  <TableRow sx={{ '& td': { fontWeight: 700 } }}>
                    {data.columns.map((c, i) => <TableCell key={c.key} align={alignOf(c)}>{i === 0 ? 'Total' : cell(c, data.totals?.[c.key])}</TableCell>)}
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
          {data && <Pager pager={pager} total={rows.length} />}
        </CardContent>
      </Card>
    </Box>
  );
}
