import { useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router';
import {
  Box, Button, Card, Chip, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { Pager } from '../components/Pager';
import type { InvoiceRow, Paged } from '../api/types';
import { fmtDate, fmtMoney, label } from '../utils/format';

export const INVOICE_STATUS_COLOR = { UNPAID: 'error', PARTIAL: 'warning', PAID: 'success', CANCELLED: 'default' } as const;

// "payment" values are understood by the API; CANCELLED is a plain status filter.
const PAYMENT_FILTERS = [
  { value: '', label: 'All' },
  { value: 'unpaid', label: 'Unpaid (incl. part-paid)' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'paid', label: 'Paid' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export default function InvoicesPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [payment, setPayment] = useState(searchParams.get('payment') ?? ''); // the dashboard links here with ?payment=unpaid
  const pager = usePager();
  const params = new URLSearchParams({ page: String(pager.page + 1), limit: String(pager.limit) });
  if (search) params.set('search', search);
  if (type) params.set('type', type);
  if (payment === 'CANCELLED') params.set('status', 'CANCELLED');
  else if (payment) params.set('payment', payment);
  const { data } = useFetch<Paged<InvoiceRow>>(`/invoices?${params}`);

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center' }}>
        <Typography variant="h5" fontWeight={600} sx={{ flexGrow: 1 }}>Job Cards</Typography>
        <Button variant="contained" component={RouterLink} to="/invoices/new">New job card</Button>
      </Box>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        <TextField size="small" label="Search job card no. / customer" value={search} onChange={(e) => { setSearch(e.target.value); pager.reset(); }} />
        <TextField size="small" select label="Type" value={type} onChange={(e) => { setType(e.target.value); pager.reset(); }} sx={{ minWidth: 140 }}>
          <MenuItem value="">All</MenuItem><MenuItem value="SALES">Sales</MenuItem><MenuItem value="SERVICE">Service</MenuItem>
        </TextField>
        <TextField size="small" select label="Payment" value={payment} onChange={(e) => { setPayment(e.target.value); pager.reset(); }} sx={{ minWidth: 210 }}>
          {PAYMENT_FILTERS.map((f) => <MenuItem key={f.value} value={f.value}>{f.label}</MenuItem>)}
        </TextField>
      </Box>
      <Card sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Job card</TableCell><TableCell>Date</TableCell><TableCell>Due</TableCell><TableCell>Customer</TableCell><TableCell>Type</TableCell>
              <TableCell align="right">Total</TableCell><TableCell align="right">Paid</TableCell><TableCell>Status</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {data?.items.map((i) => (
              <TableRow key={i.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/invoices/${i.id}`)}>
                <TableCell sx={{ fontWeight: 600 }}>{i.invoiceNo}</TableCell>
                <TableCell>{fmtDate(i.invoiceDate)}</TableCell>
                <TableCell sx={{ color: i.isOverdue ? 'error.main' : undefined, fontWeight: i.isOverdue ? 600 : undefined }}>{fmtDate(i.dueDate)}</TableCell>
                <TableCell>{i.customer.name}{i.customerBranch ? <Typography component="span" variant="caption" color="text.secondary"> · {i.customerBranch.name}</Typography> : null}</TableCell>
                <TableCell>{label(i.type)}{i.ticket ? ` · ${i.ticket.ticketNo}` : ''}</TableCell>
                <TableCell align="right">{fmtMoney(i.total)}</TableCell>
                <TableCell align="right">{fmtMoney(i.amountPaid)}</TableCell>
                <TableCell>
                  <Chip size="small" color={INVOICE_STATUS_COLOR[i.status]} label={label(i.status)} />
                  {i.isOverdue && <Chip size="small" color="error" variant="outlined" label="Overdue" sx={{ ml: 0.5 }} />}
                </TableCell>
              </TableRow>
            ))}
            {data?.items.length === 0 && <TableRow><TableCell colSpan={8} align="center">No job cards found</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Pager pager={pager} total={data?.total ?? 0} />
      </Card>
    </Box>
  );
}
