import { useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, Typography,
} from '@mui/material';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { useAuth } from '../auth/AuthContext';
import type { InvoiceDetail } from '../api/types';
import { PaymentSplit, newPayRow, payRowsToPayments, payRowsTotal, payRowsValid, type PayRow } from '../components/PaymentSplit';
import { modeLabel, paidByMode } from '../utils/payments';
import { fmtDate, fmtDateTime, fmtMoney, label } from '../utils/format';
import { DocumentView } from '../components/DocumentView';

export default function InvoiceDetailPage() {
  const { id } = useParams();
  const { user, hasRole } = useAuth();
  const isCustomer = user?.role === 'CUSTOMER';
  const { data: inv, setData, error } = useFetch<InvoiceDetail>(isCustomer ? `/me/invoices/${id}` : `/invoices/${id}`);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<PayRow[]>([newPayRow()]);
  const [err, setErr] = useState('');

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!inv) return <Typography>Loading…</Typography>;

  const pay = async () => {
    try {
      const { data } = await api.post<InvoiceDetail>(`/invoices/${inv.id}/payments`, { payments: payRowsToPayments(rows) });
      setData(data);
      setOpen(false);
    } catch (e) { setErr(errorMessage(e)); }
  };

  const cancel = async () => {
    if (!confirm(`Cancel invoice ${inv.invoiceNo}?`)) return;
    try {
      const { data } = await api.post<InvoiceDetail>(`/invoices/${inv.id}/cancel`);
      setData(data);
    } catch (e) { setErr(errorMessage(e)); }
  };

  return (
    <Box sx={{ display: 'grid', gap: 2, maxWidth: 940 }}>
      <Box className="no-print" sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        <Button variant="contained" onClick={() => window.print()}>Print / Save PDF</Button>
        {!isCustomer && inv.canEdit && <Button variant="outlined" component={RouterLink} to={`/invoices/${inv.id}/edit`}>Edit job card</Button>}
        {!isCustomer && inv.status !== 'CANCELLED' && inv.balance > 0 && <Button variant="outlined" onClick={() => { setRows([newPayRow('CASH', String(inv.balance))]); setErr(''); setOpen(true); }}>Record payment</Button>}
        {hasRole('SUPER_ADMIN') && inv.status !== 'CANCELLED' && inv.payments.length === 0 && <Button color="error" onClick={cancel}>Cancel job card</Button>}
      </Box>
      {err && <Alert className="no-print" severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {inv.status === 'CANCELLED' && <Alert severity="warning">This job card is cancelled</Alert>}
      {inv.isOverdue && <Alert className="no-print" severity="error">Overdue: payment was due on {fmtDate(inv.dueDate)}. Billing stays blocked for this customer until it is paid.</Alert>}
      {!isCustomer && !inv.canEdit && inv.status !== 'CANCELLED' && inv.payments.length > 0 && (
        <Alert className="no-print" severity="info">Payment has been received, so this job card can no longer be edited.</Alert>
      )}

      <DocumentView
        doc={{
          // the tax invoice is raised in another application, so everything printed here is a job card
          title: inv.company.titles?.jobCard ?? 'Job Card',
          docWord: inv.company.titles?.jobCard ?? 'Job Card',
          noLabel: `${inv.company.titles?.jobCard ?? 'Job Card'} No.`,
          section: inv.section ? `${inv.section.name}${inv.section.inchargeName ? ` (Incharge: ${inv.section.inchargeName})` : ''}` : undefined,
          number: inv.invoiceNo,
          date: inv.invoiceDate,
          extraDetails: [
            ...(inv.dueDate && inv.status !== 'PAID' ? [{ label: 'Due date', value: fmtDate(inv.dueDate) }] : []),
            ...(inv.ticket ? [{ label: 'Service request', value: inv.ticket.ticketNo }] : []),
          ],
          placeOfSupply: inv.placeOfSupply,
          isInterState: inv.isInterState,
          company: inv.company,
          customer: inv.customer,
          branch: inv.customerBranch,
          items: inv.items,
          subtotal: inv.subtotal,
          roundOff: inv.roundOff,
          total: inv.total,
          paid: Number(inv.amountPaid) > 0 ? { amount: inv.amountPaid, balance: inv.balance } : undefined,
          copyLabel: 'Original for recipient',
          stamp: inv.status === 'CANCELLED' ? { text: 'Cancelled', tone: 'error' } : inv.status === 'PAID' ? { text: 'Paid', tone: 'success' } : inv.isOverdue ? { text: 'Overdue', tone: 'error' } : undefined,
        }}
      />

      {inv.notes && <Typography variant="body2">Note: {inv.notes}</Typography>}
      {inv.payments.length > 0 && (
        <Box className="no-print">
          <Typography variant="overline">Payments received</Typography>
          {inv.payments.map((p) => (
            <Typography key={p.id} variant="body2">{fmtDateTime(p.paidAt)} · {fmtMoney(p.amount)} · {modeLabel(p.mode)}{p.reference ? ` (${p.reference})` : ''}</Typography>
          ))}
          {inv.payments.length > 1 && (
            <Typography variant="body2" fontWeight={600} sx={{ mt: 0.5 }}>Total {fmtMoney(inv.amountPaid)}: {paidByMode(inv.payments, fmtMoney)}</Typography>
          )}
        </Box>
      )}

      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Record payment · balance {fmtMoney(inv.balance)}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
          <Typography variant="body2" color="text.secondary">If the customer pays in more than one way, such as part cash and part GPay, add a row for each.</Typography>
          <PaymentSplit rows={rows} onChange={setRows} due={inv.balance} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={pay} disabled={!payRowsValid(rows, inv.balance)}>Save {payRowsTotal(rows) > 0 ? fmtMoney(payRowsTotal(rows)) : ''}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
