import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import dayjs from 'dayjs';
import { Alert, Autocomplete, Box, Button, Card, CardContent, IconButton, MenuItem, TextField, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import type { Dealer, SparePart } from '../api/types';
import { fmtMoney } from '../utils/format';

interface Line { part: SparePart | null; qty: string; unitCost: string; gstRate: string }
const blank: Line = { part: null, qty: '1', unitCost: '', gstRate: '0' };

/** Enter a dealer's invoice. Saving adds each line's quantity to that part's stock. */
export default function NewPurchasePage() {
  const navigate = useNavigate();
  const { data: dealers } = useFetch<Pick<Dealer, 'id' | 'name' | 'creditDays'>[]>('/dealers/active');
  const { data: parts } = useFetch<SparePart[]>('/spare-parts');
  const [dealerId, setDealerId] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [dueOverride, setDueOverride] = useState<string | null>(null); // null = follow the dealer's credit days
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Line[]>([{ ...blank }]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const dealer = dealers?.find((d) => d.id === dealerId);
  const dueDate = dueOverride ?? dayjs(invoiceDate).add(dealer?.creditDays ?? 0, 'day').format('YYYY-MM-DD');

  const set = (i: number, patch: Partial<Line>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const base = (l: Line) => Number(l.qty) * Number(l.unitCost);
  const total = lines.reduce((s, l) => s + base(l), 0);
  const valid = !!dealerId && invoiceNo.trim() !== '' && lines.every((l) => l.part && Number(l.qty) >= 1 && l.unitCost !== '' && Number(l.unitCost) >= 0);

  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      await api.post('/purchases', {
        dealerId, invoiceNo: invoiceNo.trim(), invoiceDate, dueDate, notes: notes.trim() || undefined,
        items: lines.map((l) => ({ sparePartId: l.part!.id, qty: Number(l.qty), unitCost: Number(l.unitCost), gstRate: Number(l.gstRate) })),
      });
      navigate('/purchases');
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box sx={{ display: 'grid', gap: 2, maxWidth: 1000 }}>
      <Typography variant="h5" fontWeight={600}>Receive stock from dealer</Typography>
      {err && <Alert severity="error">{err}</Alert>}
      {dealers?.length === 0 && <Alert severity="info">No dealers yet. <RouterLink to="/dealers">Add a dealer</RouterLink> first.</Alert>}
      <Card>
        <CardContent sx={{ display: 'grid', gap: 2 }}>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '2fr 1fr 1fr' } }}>
            <TextField select label="Dealer" value={dealerId} onChange={(e) => setDealerId(e.target.value)}>
              {dealers?.map((d) => <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>)}
            </TextField>
            <TextField label="Dealer's invoice no." value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} />
            <TextField type="date" label="Invoice date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          </Box>
          <TextField type="date" label="Payment due date" value={dueDate} onChange={(e) => setDueOverride(e.target.value)} sx={{ maxWidth: 260 }} slotProps={{ inputLabel: { shrink: true } }}
            helperText={dealer ? (dealer.creditDays ? `${dealer.name} gives ${dealer.creditDays} days credit` : `${dealer.name} has no credit period set. Set one on the Dealers page.`) : 'Choose a dealer'} />

          {lines.map((l, i) => (
            <Box key={i} sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr', md: '4fr 1fr 1.4fr 1.4fr auto' }, alignItems: 'center' }}>
              <Autocomplete size="small" options={parts ?? []} value={l.part} onChange={(_, v) => set(i, { part: v })}
                getOptionLabel={(p) => `${p.partNo} · ${p.name}`} isOptionEqualToValue={(a, b) => a.id === b.id}
                renderInput={(p) => <TextField {...p} label="Spare part" />} />
              <TextField size="small" type="number" label="Qty" value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} inputProps={{ min: 1 }} />
              <TextField size="small" type="number" label="Unit cost (₹)" value={l.unitCost} onChange={(e) => set(i, { unitCost: e.target.value })} inputProps={{ min: 0 }} />
              <Typography align="right">{l.unitCost ? fmtMoney(base(l)) : '—'}</Typography>
              <IconButton onClick={() => setLines(lines.filter((_, j) => j !== i))} disabled={lines.length === 1}><DeleteIcon /></IconButton>
            </Box>
          ))}
          <Button onClick={() => setLines([...lines, { ...blank }])} sx={{ justifySelf: 'start' }}>Add line</Button>
          <Typography variant="h6">Invoice total: {fmtMoney(total)}</Typography>
          <TextField label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button variant="contained" size="large" onClick={save} disabled={!valid || busy}>Save and add to stock</Button>
            <Button size="large" component={RouterLink} to="/purchases">Cancel</Button>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}
