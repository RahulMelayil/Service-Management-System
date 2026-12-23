import { useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router';
import dayjs from 'dayjs';
import { Alert, Autocomplete, Box, Button, Card, CardContent, IconButton, MenuItem, TextField, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import { api, errorMessage } from '../api/client';
import type { Customer, CustomerBranch, CustomerSection, EstimateDetail, Paged, Product } from '../api/types';
import { fmtMoney } from '../utils/format';

interface Line { productId?: string; description: string; hsnSac: string; qty: number; unit: string; unitPrice: number; gstRate: number }
const blank: Line = { description: '', hsnSac: '', qty: 1, unit: 'Nos', unitPrice: 0, gstRate: 0 };

/** New estimate, or (with an :id in the route) edit one that is still open. */
export default function NewEstimatePage() {
  const { id } = useParams();
  const editing = !!id;
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [branches, setBranches] = useState<CustomerBranch[]>([]);
  const [branchId, setBranchId] = useState('');
  const [sections, setSections] = useState<CustomerSection[]>([]);
  const [sectionId, setSectionId] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [lines, setLines] = useState<Line[]>([{ ...blank }]);
  const [estimateDate, setEstimateDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [validUntil, setValidUntil] = useState('');
  const [estimateNo, setEstimateNo] = useState('');
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.get<Product[]>('/products').then((r) => setProducts(r.data)); }, []);
  useEffect(() => {
    if (editing) return;
    const h = setTimeout(() => api.get<Paged<Customer>>('/customers', { params: { search: query } }).then((r) => setCustomers(r.data.items)), 300);
    return () => clearTimeout(h);
  }, [query, editing]);

  useEffect(() => {
    if (!id) return;
    api.get<EstimateDetail>(`/estimates/${id}`).then((r) => {
      const e = r.data;
      setEstimateNo(e.estimateNo);
      setCustomer(e.customer);
      setBranchId(e.customerBranch?.id ?? '');
      setSectionId(e.section?.id ?? '');
      setEstimateDate(dayjs(e.estimateDate).format('YYYY-MM-DD'));
      setValidUntil(e.validUntil ? dayjs(e.validUntil).format('YYYY-MM-DD') : '');
      setNotes(e.notes ?? '');
      setLines(e.items.map((i) => ({ productId: i.productId ?? undefined, description: i.description, hsnSac: i.hsnSac ?? '', qty: Number(i.qty), unit: i.unit || 'Nos', unitPrice: Number(i.unitPrice), gstRate: Number(i.gstRate) })));
    }).catch((e) => setErr(errorMessage(e)));
  }, [id]);

  useEffect(() => {
    setBranches([]);
    setSections([]);
    if (!editing) { setBranchId(''); setSectionId(''); }
    if (customer) {
      api.get<{ branches: CustomerBranch[]; sections: CustomerSection[] }>(`/customers/${customer.id}`)
        .then((r) => { setBranches(r.data.branches); setSections(r.data.sections ?? []); })
        .catch(() => undefined);
    }
  }, [customer, editing]);

  const set = (i: number, patch: Partial<Line>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const total = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);

  const save = async () => {
    setErr('');
    setBusy(true);
    try {
      const items = lines.map((l) => ({ ...l, hsnSac: l.hsnSac || undefined }));
      if (editing) {
        await api.patch(`/estimates/${id}`, { items, notes, estimateDate, validUntil: validUntil || null, customerBranchId: branchId || null, sectionId: sectionId || null });
        navigate(`/estimates/${id}`);
      } else {
        const { data } = await api.post('/estimates', {
          customerId: customer?.id, customerBranchId: branchId || undefined, sectionId: sectionId || undefined, items, notes: notes || undefined,
          estimateDate, validUntil: validUntil || undefined,
        });
        navigate(`/estimates/${data.id}`);
      }
    } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Box sx={{ display: 'grid', gap: 2, maxWidth: 1000 }}>
      <Typography variant="h5" fontWeight={600}>{editing ? `Edit estimate ${estimateNo}` : 'New estimate'}</Typography>
      {err && <Alert severity="error">{err}</Alert>}
      <Card><CardContent sx={{ display: 'grid', gap: 2 }}>
        {editing ? (
          <Typography><b>{customer?.name}</b></Typography>
        ) : (
          <Autocomplete options={customers} value={customer} onChange={(_, v) => setCustomer(v)} onInputChange={(_, v) => setQuery(v)}
            getOptionLabel={(c) => `${c.name} · ${c.mobile}`} isOptionEqualToValue={(a, b) => a.id === b.id} filterOptions={(x) => x}
            renderInput={(p) => <TextField {...p} label="Customer" />} />
        )}
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr 1fr' } }}>
          {branches.length > 0 ? (
            <TextField select label="Estimate for branch" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <MenuItem value="">Head office / not specified</MenuItem>
              {branches.filter((b) => b.isActive || b.id === branchId).map((b) => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}
            </TextField>
          ) : <Box />}
          <TextField type="date" label="Date" value={estimateDate} onChange={(e) => setEstimateDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField type="date" label="Valid until (optional)" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        </Box>
        {sections.length > 0 && (
          <TextField select label="Section / department" value={sectionId} onChange={(e) => setSectionId(e.target.value)} sx={{ maxWidth: 420 }}
            helperText="Printed on the estimate, e.g. Electronics section">
            <MenuItem value="">Not specified</MenuItem>
            {sections.filter((s) => s.isActive || s.id === sectionId).map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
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
        <Typography variant="h6">Total: {fmtMoney(Math.round(total))}</Typography>
        <TextField label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button variant="contained" size="large" onClick={save} disabled={busy || !customer || lines.some((l) => !l.description || l.qty <= 0)}>
            {editing ? 'Save changes' : 'Create estimate'}
          </Button>
          <Button size="large" component={RouterLink} to={editing ? `/estimates/${id}` : '/estimates'}>Cancel</Button>
        </Box>
      </CardContent></Card>
    </Box>
  );
}
