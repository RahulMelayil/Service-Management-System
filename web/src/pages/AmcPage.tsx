import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { useSearchParams } from 'react-router';
import {
  Alert, Autocomplete, Box, Button, Card, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { Pager } from '../components/Pager';
import type { Asset, Customer, Paged } from '../api/types';
import { fmtDate, fmtMoney } from '../utils/format';

interface AmcRow {
  id: string;
  contractNo: string;
  startDate: string;
  endDate: string;
  value: string;
  visitsIncluded: number;
  state: 'ACTIVE' | 'EXPIRED' | 'UPCOMING' | 'RENEWED';
  daysLeft: number;
  customer: { id: string; name: string; mobile: string };
  _count: { assets: number };
}

const STATE_COLOR = { ACTIVE: 'success', EXPIRED: 'error', UPCOMING: 'info', RENEWED: 'default' } as const;

export default function AmcPage() {
  const [searchParams] = useSearchParams();
  const [filter, setFilter] = useState(searchParams.get('expiring') ?? ''); // the AMC alert links here with ?expiring=30
  const pager = usePager();
  const { data, reload } = useFetch<Paged<AmcRow>>(`/amc?${pager.query}${filter ? `&expiringInDays=${filter}` : ''}`);
  const [open, setOpen] = useState(false);
  const [renewing, setRenewing] = useState<AmcRow | null>(null);
  const [err, setErr] = useState('');

  // create form
  const [q, setQ] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [start, setStart] = useState(dayjs().format('YYYY-MM-DD'));
  const [end, setEnd] = useState(dayjs().add(1, 'year').subtract(1, 'day').format('YYYY-MM-DD'));
  const [value, setValue] = useState('');
  const [visits, setVisits] = useState('4');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    const h = setTimeout(() => api.get<Paged<Customer>>('/customers', { params: { search: q } }).then((r) => setCustomers(r.data.items)), 300);
    return () => clearTimeout(h);
  }, [q]);

  useEffect(() => {
    setPicked([]);
    if (customer) api.get<{ assets: Asset[] }>(`/customers/${customer.id}`).then((r) => setAssets(r.data.assets));
    else setAssets([]);
  }, [customer]);

  const create = async () => {
    try {
      await api.post('/amc', { customerId: customer!.id, assetIds: picked, startDate: start, endDate: end, value: Number(value), visitsIncluded: Number(visits), notes: notes.trim() || undefined });
      setOpen(false);
      setNotes('');
      await reload();
    } catch (e) { setErr(errorMessage(e)); }
  };

  const renew = async () => {
    try {
      await api.post(`/amc/${renewing!.id}/renew`, { endDate: end, value: Number(value), visitsIncluded: Number(visits) });
      setRenewing(null);
      await reload();
    } catch (e) { setErr(errorMessage(e)); }
  };

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <Typography variant="h5" fontWeight={600} sx={{ flexGrow: 1 }}>AMC contracts</Typography>
        <Button variant="contained" onClick={() => setOpen(true)}>New AMC</Button>
      </Box>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      <TextField size="small" select label="Show" value={filter} onChange={(e) => { setFilter(e.target.value); pager.reset(); }} sx={{ maxWidth: 240 }}>
        <MenuItem value="">All contracts</MenuItem>
        <MenuItem value="30">Ending in 30 days</MenuItem>
        <MenuItem value="90">Ending in 90 days</MenuItem>
      </TextField>
      <Card sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead><TableRow><TableCell>Contract</TableCell><TableCell>Customer</TableCell><TableCell>Period</TableCell><TableCell align="right">Assets</TableCell><TableCell align="right">Value</TableCell><TableCell>Status</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {data?.items.map((c) => (
              <TableRow key={c.id}>
                <TableCell>{c.contractNo}</TableCell>
                <TableCell>{c.customer.name}<br /><Typography variant="caption">{c.customer.mobile}</Typography></TableCell>
                <TableCell>{fmtDate(c.startDate)} – {fmtDate(c.endDate)}</TableCell>
                <TableCell align="right">{c._count.assets || <Typography variant="caption" color="text.secondary">All equipment</Typography>}</TableCell>
                <TableCell align="right">{fmtMoney(c.value)}</TableCell>
                <TableCell>
                  <Chip size="small" color={STATE_COLOR[c.state]} label={c.state === 'ACTIVE' ? `${c.daysLeft} days left` : c.state.toLowerCase()} />
                </TableCell>
                <TableCell>
                  {c.state !== 'RENEWED' && (
                    <Button size="small" onClick={() => {
                      setRenewing(c);
                      setEnd(dayjs(c.endDate).add(1, 'year').format('YYYY-MM-DD'));
                      setValue(String(Number(c.value)));
                      setVisits(String(c.visitsIncluded));
                    }}>Renew</Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {data?.items.length === 0 && <TableRow><TableCell colSpan={7} align="center">No contracts found</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Pager pager={pager} total={data?.total ?? 0} />
      </Card>

      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>New AMC contract</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          <Autocomplete options={customers} value={customer} onChange={(_, v) => setCustomer(v)} onInputChange={(_, v) => setQ(v)}
            getOptionLabel={(c) => `${c.name} · ${c.mobile}`} isOptionEqualToValue={(a, b) => a.id === b.id} filterOptions={(x) => x}
            renderInput={(p) => <TextField {...p} label="Customer" />} />
          {customer && (
            <Alert severity="info">
              {assets.length === 0
                ? 'This customer has no assets on record, which is fine for equipment we did not sell. The contract will cover their equipment in general.'
                : 'Tick the equipment this contract covers. Leave all unticked to cover the customer\'s equipment in general, including items we did not sell.'}
            </Alert>
          )}
          {assets.map((a) => (
            <FormControlLabel key={a.id}
              control={<Checkbox checked={picked.includes(a.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, a.id] : picked.filter((x) => x !== a.id))} />}
              label={`${a.product.category}: ${a.product.brand} ${a.product.model}${a.serialNo ? ` · ${a.serialNo}` : ''}`} />
          ))}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: '1fr 1fr' }}>
            <TextField type="date" label="Start" value={start} onChange={(e) => setStart(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField type="date" label="End" value={end} onChange={(e) => setEnd(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField type="number" label="Contract value (₹)" value={value} onChange={(e) => setValue(e.target.value)} />
            <TextField type="number" label="Visits included" value={visits} onChange={(e) => setVisits(e.target.value)} />
          </Box>
          <TextField label="What is covered (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} multiline minRows={2}
            helperText="e.g. 12 desktops and 2 printers at Branch A" />
          <Typography variant="body2" color="text.secondary">Bill the AMC fee from Job Cards → New job card.</Typography>
        </DialogContent>
        <DialogActions><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="contained" disabled={!customer || !value} onClick={create}>Create</Button></DialogActions>
      </Dialog>

      <Dialog open={!!renewing} onClose={() => setRenewing(null)} fullWidth maxWidth="xs">
        <DialogTitle>Renew {renewing?.contractNo}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          <TextField type="date" label="New end date" value={end} onChange={(e) => setEnd(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField type="number" label="Contract value (₹)" value={value} onChange={(e) => setValue(e.target.value)} />
          <TextField type="number" label="Visits included" value={visits} onChange={(e) => setVisits(e.target.value)} />
        </DialogContent>
        <DialogActions><Button onClick={() => setRenewing(null)}>Cancel</Button><Button variant="contained" onClick={renew}>Renew</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
