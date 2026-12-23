import { useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';
import dayjs from 'dayjs';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, IconButton, MenuItem, TextField, Typography,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import { api, errorMessage } from '../api/client';
import type { BillingStatus, Customer, CustomerBranch, CustomerSection, InvoiceDetail, Paged, Product } from '../api/types';
import { PaymentSplit, newPayRow, payRowsToPayments, payRowsTotal, payRowsValid, type PayRow } from '../components/PaymentSplit';
import { modeLabel, paidByMode } from '../utils/payments';
import { fmtDate, fmtMoney, label } from '../utils/format';
import { termsLabel } from './CustomersPage';

interface Line { productId?: string; description: string; hsnSac: string; qty: number; unit: string; unitPrice: number; gstRate: number }
const blank: Line = { description: '', hsnSac: '', qty: 1, unit: 'Nos', unitPrice: 0, gstRate: 0 };
type CustomerInfo = Customer & { branches: CustomerBranch[]; sections?: CustomerSection[]; billing: BillingStatus };

/** New sales invoice, or (with an :id in the route) edit an invoice that has not been paid yet. */
export default function NewSalesInvoicePage() {
  const { id } = useParams();
  const editing = !!id;
  const navigate = useNavigate();
  const [customerQuery, setCustomerQuery] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [info, setInfo] = useState<CustomerInfo | null>(null);
  const [branchId, setBranchId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [lines, setLines] = useState<Line[]>([{ ...blank }]);
  const [invoiceDate, setInvoiceDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [invoiceNo, setInvoiceNo] = useState('');
  const [payRows, setPayRows] = useState<PayRow[]>([newPayRow()]); // received now; leave empty if nothing was paid
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.get<Product[]>('/products').then((r) => setProducts(r.data)); }, []);
  useEffect(() => {
    if (editing) return;
    const h = setTimeout(() => api.get<Paged<Customer>>('/customers', { params: { search: customerQuery } }).then((r) => setCustomers(r.data.items)), 300);
    return () => clearTimeout(h);
  }, [customerQuery, editing]);

  // edit mode: load the invoice
  useEffect(() => {
    if (!id) return;
    api.get<InvoiceDetail>(`/invoices/${id}`).then((r) => {
      const inv = r.data;
      if (!inv.canEdit) setLocked(true);
      setInvoiceNo(inv.invoiceNo);
      setCustomer(inv.customer);
      setBranchId(inv.customerBranch?.id ?? '');
      setSectionId(inv.section?.id ?? '');
      setInvoiceDate(dayjs(inv.invoiceDate).format('YYYY-MM-DD'));
      setNotes(inv.notes ?? '');
      setLines(inv.items.map((i) => ({
        productId: i.productId ?? undefined, description: i.description, hsnSac: i.hsnSac ?? '',
        qty: Number(i.qty), unit: i.unit || 'Nos', unitPrice: Number(i.unitPrice), gstRate: Number(i.gstRate),
      })));
    }).catch((e) => setErr(errorMessage(e)));
  }, [id]);

  // branches and credit position of the chosen customer
  useEffect(() => {
    setInfo(null);
    if (!editing) { setBranchId(''); setSectionId(''); }
    if (customer) api.get<CustomerInfo>(`/customers/${customer.id}`).then((r) => setInfo(r.data)).catch(() => undefined);
  }, [customer, editing]);

  const set = (i: number, patch: Partial<Line>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const total = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const blocked = !editing && !!info?.billing.blocked; // editing an existing invoice is never blocked

  const save = async () => {
    setErr('');
    setBusy(true);
    try {
      const items = lines.map((l) => ({ ...l, hsnSac: l.hsnSac || undefined }));
      if (editing) {
        await api.patch(`/invoices/${id}`, { items, notes, invoiceDate, customerBranchId: branchId || null, sectionId: sectionId || null });
        navigate(`/invoices/${id}`);
      } else {
        const { data } = await api.post('/invoices', {
          customerId: customer?.id,
          customerBranchId: branchId || undefined,
          sectionId: sectionId || undefined,
          items,
          notes: notes || undefined,
          payments: payRowsToPayments(payRows).length > 0 ? payRowsToPayments(payRows) : undefined,
        });
        navigate(`/invoices/${data.id}`);
      }
    } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Box sx={{ display: 'grid', gap: 2, maxWidth: 1000 }}>
      <Typography variant="h5" fontWeight={600}>{editing ? `Edit job card ${invoiceNo}` : 'New job card'}</Typography>
      {err && <Alert severity="error">{err}</Alert>}
      {locked && <Alert severity="warning">Payment has been received, so this job card can no longer be edited. <RouterLink to={`/invoices/${id}`}>Back to the job card</RouterLink></Alert>}
      {blocked && info && (
        <Alert severity="error">
          Billing is blocked for {info.name}: {fmtMoney(info.billing.overdueAmount)} is overdue ({info.billing.overdue.map((i) => `${i.invoiceNo}, due ${fmtDate(i.dueDate)}`).join('; ')}). Collect the payment first.
        </Alert>
      )}
      <Card><CardContent sx={{ display: 'grid', gap: 2 }}>
        {editing ? (
          <Typography><b>{customer?.name}</b></Typography>
        ) : (
          <Autocomplete options={customers} value={customer} onChange={(_, v) => setCustomer(v)} onInputChange={(_, v) => setCustomerQuery(v)}
            getOptionLabel={(c) => `${c.name} · ${c.mobile}`} isOptionEqualToValue={(a, b) => a.id === b.id} filterOptions={(x) => x}
            renderInput={(p) => <TextField {...p} label="Customer" />} />
        )}
        {info && !blocked && <Typography variant="body2" color="text.secondary">Payment terms: {termsLabel(info)} · Outstanding: {fmtMoney(info.billing.outstanding)}</Typography>}
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
          {!!info?.branches.length && (
            <TextField select label="Bill to branch" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <MenuItem value="">Head office / not specified</MenuItem>
              {info.branches.filter((b) => b.isActive || b.id === branchId).map((b) => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}
            </TextField>
          )}
          {editing && <TextField type="date" label="Job card date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />}
        </Box>
        {!!info?.sections?.length && (
          <TextField select label="Section / department" value={sectionId} onChange={(e) => setSectionId(e.target.value)} sx={{ maxWidth: 420 }}>
            <MenuItem value="">Not specified</MenuItem>
            {info.sections.filter((s) => s.isActive || s.id === sectionId).map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
          </TextField>
        )}
        {lines.map((l, i) => (
          <Box key={i} sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr', md: '2fr 3fr 0.9fr 0.9fr 1.2fr auto' }, alignItems: 'center' }}>
            <TextField select size="small" label="Product" value={l.productId ?? ''} onChange={(e) => {
              const p = products.find((x) => x.id === e.target.value);
              set(i, p ? { productId: p.id, description: `${p.brand} ${p.model}`, unitPrice: Number(p.price) } : { productId: undefined });
            }}>
              <MenuItem value="">Custom item</MenuItem>
              {products.map((p) => <MenuItem key={p.id} value={p.id}>{p.brand} {p.model}</MenuItem>)}
            </TextField>
            <TextField size="small" label="Description" value={l.description} onChange={(e) => set(i, { description: e.target.value })} />
            <TextField size="small" type="number" label="Qty" value={l.qty} onChange={(e) => set(i, { qty: Number(e.target.value) })} />
            <TextField size="small" label="Unit" value={l.unit} onChange={(e) => set(i, { unit: e.target.value })} />
            <TextField size="small" type="number" label="Rate (₹)" value={l.unitPrice} onChange={(e) => set(i, { unitPrice: Number(e.target.value) })} />
            <IconButton onClick={() => setLines(lines.filter((_, j) => j !== i))} disabled={lines.length === 1}><DeleteIcon /></IconButton>
          </Box>
        ))}
        <Button onClick={() => setLines([...lines, { ...blank }])} sx={{ justifySelf: 'start' }}>Add line</Button>
        <Typography variant="h6">Total: {fmtMoney(total)}</Typography>
        {!editing && (
          <Box sx={{ display: 'grid', gap: 1 }}>
            <Typography variant="subtitle2">Payment received now (optional)</Typography>
            <PaymentSplit rows={payRows} onChange={setPayRows} due={Math.round(total)} />
          </Box>
        )}
        <TextField label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button variant="contained" size="large" onClick={save} disabled={busy || locked || blocked || !customer || lines.some((l) => !l.description || l.qty <= 0) || (!editing && payRowsTotal(payRows) > Math.round(total) + 0.01)}>
            {editing ? 'Save changes' : 'Create job card'}
          </Button>
          {editing && <Button size="large" component={RouterLink} to={`/invoices/${id}`}>Cancel</Button>}
        </Box>
      </CardContent></Card>
    </Box>
  );
}
