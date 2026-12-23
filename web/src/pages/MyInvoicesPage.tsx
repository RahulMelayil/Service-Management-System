import { useNavigate, useSearchParams } from 'react-router';
import { Alert, Box, Card, Chip, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { Pager } from '../components/Pager';
import type { BillingStatus, InvoiceRow, PaymentTerms } from '../api/types';
import { fmtDate, fmtMoney, label } from '../utils/format';

export default function MyInvoicesPage() {
  const navigate = useNavigate();
  const pager = usePager();
  const { data } = useFetch<InvoiceRow[]>('/me/invoices');
  const { data: billing } = useFetch<BillingStatus & { paymentTerms: PaymentTerms; creditDays: number }>('/me/billing');
  const [searchParams, setSearchParams] = useSearchParams();
  const branch = searchParams.get('branch') ?? ''; // from the branch-wise dashboard
  const payment = searchParams.get('payment') ?? ''; // the dashboard tiles link here with ?payment=unpaid|overdue|paid
  const overdueIds = new Set(billing?.overdue.map((o) => o.id));
  const all = data ?? [];
  const rows = all.filter((i) => (!branch || i.customerBranch?.id === branch) && (payment === 'unpaid' ? ['UNPAID', 'PARTIAL'].includes(i.status) : payment === 'paid' ? i.status === 'PAID' : payment === 'overdue' ? overdueIds.has(i.id) : true));
  const pageRows = rows.slice(pager.page * pager.limit, (pager.page + 1) * pager.limit);

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Typography variant="h5" fontWeight={600}>My job cards</Typography>
      {billing && (
        <Typography color="text.secondary">
          Payment terms: {billing.paymentTerms === 'CREDIT' ? `${billing.creditDays} days credit` : 'cash on delivery'} · Outstanding: {fmtMoney(billing.outstanding)}
        </Typography>
      )}
      {billing?.blocked && (
        <Alert severity="error">
          You have {fmtMoney(billing.overdueAmount)} overdue. New job cards cannot be raised until it is paid. Please contact us to settle it.
        </Alert>
      )}
      <TextField size="small" select label="Show" value={payment} onChange={(e) => { setSearchParams({ ...(e.target.value ? { payment: e.target.value } : {}), ...(branch ? { branch } : {}) }); pager.reset(); }} sx={{ maxWidth: 220 }}>
        <MenuItem value="">All job cards</MenuItem>
        <MenuItem value="unpaid">Unpaid</MenuItem>
        <MenuItem value="overdue">Overdue</MenuItem>
        <MenuItem value="paid">Paid</MenuItem>
      </TextField>
      <Card sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead><TableRow><TableCell>Job card</TableCell><TableCell>Date</TableCell><TableCell>Due</TableCell><TableCell>For</TableCell><TableCell align="right">Total</TableCell><TableCell align="right">Paid</TableCell><TableCell>Status</TableCell></TableRow></TableHead>
          <TableBody>
            {pageRows.map((i) => (
              <TableRow key={i.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/invoices/${i.id}`)}>
                <TableCell>{i.invoiceNo}</TableCell>
                <TableCell>{fmtDate(i.invoiceDate)}</TableCell>
                <TableCell sx={{ color: overdueIds.has(i.id) ? 'error.main' : undefined }}>{fmtDate(i.dueDate)}</TableCell>
                <TableCell>{i.ticket ? `Service ${i.ticket.ticketNo}` : 'Purchase'}</TableCell>
                <TableCell align="right">{fmtMoney(i.total)}</TableCell>
                <TableCell align="right">{fmtMoney(i.amountPaid)}</TableCell>
                <TableCell>
                  <Chip size="small" label={label(i.status)} color={i.status === 'PAID' ? 'success' : 'warning'} />
                  {overdueIds.has(i.id) && <Chip size="small" color="error" variant="outlined" label="Overdue" sx={{ ml: 0.5 }} />}
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && <TableRow><TableCell colSpan={7}>{all.length ? 'No job cards match this filter' : 'No job cards yet'}</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Pager pager={pager} total={rows.length} />
      </Card>
    </Box>
  );
}
