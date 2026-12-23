import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Alert, Box, Card, CardContent, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { Pager } from './Pager';
import type { EngineerMoney as Money, MoneyBucket, MoneyStatus } from '../api/types';
import { fmtMoney } from '../utils/format';

const PERIODS = [
  { months: 1, label: 'This month' },
  { months: 3, label: 'Last 3 months' },
  { months: 6, label: 'Last 6 months' },
  { months: 12, label: 'Last 12 months' },
];
const STATUSES: MoneyStatus[] = ['PENDING', 'APPROVED', 'CLOSED'];

/** One amount that opens the matching list, already filtered to that engineer and status. */
function Amount({ to, v }: { to: string; v: { count: number; amount: number } }) {
  if (!v.count) return <Typography component="span" color="text.disabled">—</Typography>;
  return <RouterLink to={to} title={`${v.count} ${v.count === 1 ? 'entry' : 'entries'}`}>{fmtMoney(v.amount)}</RouterLink>;
}

function cells(path: string, staffId: string | null, b: MoneyBucket) {
  const q = (status?: MoneyStatus) => {
    const p = new URLSearchParams();
    if (staffId) p.set('staffId', staffId);
    if (status) p.set('status', status);
    const s = p.toString();
    return s ? `${path}?${s}` : path;
  };
  return (
    <>
      {STATUSES.map((s) => <TableCell key={s} align="right"><Amount to={q(s)} v={b[s]} /></TableCell>)}
      <TableCell align="right" sx={{ fontWeight: 700 }}><Amount to={q()} v={b.total} /></TableCell>
    </>
  );
}

/** Collected and reimbursed amounts for every engineer, each figure linking to the entries behind it. */
export function EngineerMoney() {
  const [months, setMonths] = useState(1);
  const pager = usePager();
  const { data, error } = useFetch<Money>(`/dashboard/engineer-money?months=${months}`);
  const rows = data?.rows ?? [];
  const pageRows = rows.slice(pager.page * pager.limit, (pager.page + 1) * pager.limit);
  const head = (
    <>
      <TableCell align="right">Pending</TableCell><TableCell align="right">Approved</TableCell><TableCell align="right">Closed</TableCell><TableCell align="right">Total</TableCell>
    </>
  );

  return (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 1 }}>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>Engineer collections and reimbursements</Typography>
          <TextField size="small" select value={months} onChange={(e) => { setMonths(Number(e.target.value)); pager.reset(); }} sx={{ minWidth: 150 }}>
            {PERIODS.map((p) => <MenuItem key={p.months} value={p.months}>{p.label}</MenuItem>)}
          </TextField>
        </Box>
        {error && <Alert severity="error">{error}</Alert>}
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Money engineers collected from customers, and expenses they claimed from the company. Click an amount to see the entries.
        </Typography>
        {data && (
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell rowSpan={2}>Engineer</TableCell>
                  <TableCell colSpan={4} align="center" sx={{ borderLeft: 1, borderColor: 'divider' }}>Collected from customers</TableCell>
                  <TableCell colSpan={4} align="center" sx={{ borderLeft: 1, borderColor: 'divider' }}>Reimbursement claims</TableCell>
                </TableRow>
                <TableRow>{head}{head}</TableRow>
              </TableHead>
              <TableBody>
                {pageRows.map((r) => (
                  <TableRow key={r.id} hover>
                    <TableCell sx={{ fontWeight: 600 }}>{r.name}{!r.active && <Typography component="span" variant="caption" color="text.secondary"> (inactive)</Typography>}</TableCell>
                    {cells('/collections', r.id, r.collected)}
                    {cells('/reimbursements', r.id, r.reimbursed)}
                  </TableRow>
                ))}
                {rows.length === 0 && <TableRow><TableCell colSpan={9} align="center">Nothing recorded in this period</TableCell></TableRow>}
                {rows.length > 1 && (
                  <TableRow sx={{ '& td': { fontWeight: 700 } }}>
                    <TableCell>All engineers</TableCell>
                    {cells('/collections', null, data.totals.collected)}
                    {cells('/reimbursements', null, data.totals.reimbursed)}
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </Box>
        )}
        {data && <Pager pager={pager} total={rows.length} />}
      </CardContent>
    </Card>
  );
}
