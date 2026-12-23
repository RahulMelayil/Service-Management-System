import { useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router';
import {
  Alert, Box, Button, Card, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { Pager } from '../components/Pager';
import type { Paged, SparePart, StockMovementRow } from '../api/types';
import { fmtDateTime, fmtMoney, label } from '../utils/format';

function HistoryDialog({ part, onClose }: { part: SparePart | null; onClose: () => void }) {
  const pager = usePager();
  const { data } = useFetch<Paged<StockMovementRow>>(part ? `/spare-parts/${part.id}/movements?${pager.query}` : null);
  return (
    <Dialog open={!!part} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>Stock history · {part?.name} (now {part?.stockQty})</DialogTitle>
      <DialogContent sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow><TableCell>When</TableCell><TableCell>Type</TableCell><TableCell align="right">Qty</TableCell><TableCell align="right">Balance</TableCell><TableCell>Details</TableCell><TableCell>By</TableCell></TableRow>
          </TableHead>
          <TableBody>
            {data?.items.map((m) => (
              <TableRow key={m.id}>
                <TableCell>{fmtDateTime(m.createdAt)}</TableCell>
                <TableCell>{label(m.type)}</TableCell>
                <TableCell align="right" sx={{ fontWeight: 600, color: m.qty < 0 ? 'error.main' : 'success.main' }}>{m.qty > 0 ? `+${m.qty}` : m.qty}</TableCell>
                <TableCell align="right">{m.balanceAfter}</TableCell>
                <TableCell>{m.note ?? '—'}</TableCell>
                <TableCell>{m.createdBy?.name ?? '—'}</TableCell>
              </TableRow>
            ))}
            {data?.items.length === 0 && <TableRow><TableCell colSpan={6} align="center">No movements yet</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Pager pager={pager} total={data?.total ?? 0} />
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
}

export default function SparesPage() {
  const [search, setSearch] = useState('');
  const [searchParams] = useSearchParams();
  const [lowOnly, setLowOnly] = useState(searchParams.get('lowStock') === '1'); // the low-stock alert links here
  const pager = usePager();
  const { data, reload } = useFetch<Paged<SparePart>>(`/spare-parts?${pager.query}&search=${encodeURIComponent(search)}${lowOnly ? '&lowStock=true' : ''}`);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ partNo: '', name: '', unitPrice: '', stockQty: '0', minStock: '5' });
  const [edit, setEdit] = useState<SparePart | null>(null);
  const [editForm, setEditForm] = useState({ name: '', unitPrice: '', minStock: '' });
  const [adjust, setAdjust] = useState<SparePart | null>(null);
  const [history, setHistory] = useState<SparePart | null>(null);
  const [adjQty, setAdjQty] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [err, setErr] = useState('');

  const create = async () => {
    try {
      await api.post('/spare-parts', {
        partNo: form.partNo, name: form.name,
        unitPrice: Number(form.unitPrice), stockQty: Number(form.stockQty), minStock: Number(form.minStock),
      });
      setOpen(false);
      await reload();
    } catch (e) { setErr(errorMessage(e)); }
  };

  const openEdit = (s: SparePart) => { setEdit(s); setEditForm({ name: s.name, unitPrice: String(Number(s.unitPrice)), minStock: String(s.minStock) }); };
  const saveEdit = async () => {
    try {
      await api.patch(`/spare-parts/${edit!.id}`, { name: editForm.name.trim(), unitPrice: Number(editForm.unitPrice), minStock: Number(editForm.minStock) });
      setEdit(null);
      await reload();
    } catch (e) { setErr(errorMessage(e)); }
  };

  const doAdjust = async () => {
    try {
      await api.post(`/spare-parts/${adjust!.id}/adjust-stock`, { qty: Number(adjQty), reason: adjReason });
      setAdjust(null); setAdjQty(''); setAdjReason('');
      await reload();
    } catch (e) { setErr(errorMessage(e)); }
  };

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        <Typography variant="h5" fontWeight={600} sx={{ flexGrow: 1 }}>Spare parts</Typography>
        <Button component={RouterLink} to="/purchases/new" variant="outlined">Receive stock from dealer</Button>
        <Button variant="contained" onClick={() => setOpen(true)}>Add part</Button>
      </Box>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
        <TextField size="small" label="Search" value={search} onChange={(e) => { setSearch(e.target.value); pager.reset(); }} sx={{ maxWidth: 320 }} />
        <FormControlLabel control={<Checkbox checked={lowOnly} onChange={(e) => { setLowOnly(e.target.checked); pager.reset(); }} />} label="Needs purchase (at or below minimum stock)" />
      </Box>
      <Card sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow><TableCell>Part no.</TableCell><TableCell>Name</TableCell><TableCell align="right">Price</TableCell><TableCell align="right">Stock</TableCell><TableCell align="right">Minimum</TableCell><TableCell /></TableRow>
          </TableHead>
          <TableBody>
            {data?.items.map((s) => (
              <TableRow key={s.id}>
                <TableCell>{s.partNo}</TableCell><TableCell>{s.name}</TableCell>
                <TableCell align="right">{fmtMoney(s.unitPrice)}</TableCell>
                <TableCell align="right" sx={{ color: s.stockQty <= s.minStock ? 'error.main' : undefined, fontWeight: 600 }}>
                  {s.stockQty}
                  {s.stockQty <= s.minStock && <Chip size="small" color={s.stockQty === 0 ? 'error' : 'warning'} label={s.stockQty === 0 ? 'Out of stock' : 'Purchase needed'} sx={{ ml: 1 }} />}
                </TableCell>
                <TableCell align="right">{s.minStock}</TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                  {s.stockQty <= s.minStock && <Button size="small" color="warning" component={RouterLink} to="/purchases/new">Order</Button>}
                  <Button size="small" onClick={() => openEdit(s)}>Edit</Button>
                  <Button size="small" onClick={() => setHistory(s)}>History</Button>
                  <Button size="small" onClick={() => setAdjust(s)}>Adjust</Button>
                </TableCell>
              </TableRow>
            ))}
            {data?.items.length === 0 && <TableRow><TableCell colSpan={6} align="center">No spare parts found</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Pager pager={pager} total={data?.total ?? 0} />
      </Card>

      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Add spare part</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {(['partNo', 'name', 'unitPrice', 'stockQty', 'minStock'] as const).map((k) => (
            <TextField key={k} label={{ partNo: 'Part number', name: 'Name', unitPrice: 'Selling price (₹)', stockQty: 'Opening stock', minStock: 'Minimum stock' }[k]}
              helperText={k === 'minStock' ? 'When stock falls to this number or below, a purchase alert is raised' : undefined}
              type={['unitPrice', 'stockQty', 'minStock'].includes(k) ? 'number' : 'text'}
              value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
          ))}
          <Typography variant="body2" color="text.secondary">Later stock comes in through dealer purchase invoices and goes out when engineers use parts on requests.</Typography>
        </DialogContent>
        <DialogActions><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="contained" onClick={create}>Save</Button></DialogActions>
      </Dialog>

      <Dialog open={!!edit} onClose={() => setEdit(null)} fullWidth maxWidth="xs">
        <DialogTitle>Edit {edit?.partNo}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          <TextField label="Name" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
          <TextField type="number" label="Selling price (₹)" value={editForm.unitPrice} onChange={(e) => setEditForm({ ...editForm, unitPrice: e.target.value })} />
          <TextField type="number" label="Minimum stock" value={editForm.minStock} onChange={(e) => setEditForm({ ...editForm, minStock: e.target.value })}
            helperText="When stock falls to this number or below, a purchase alert is raised" slotProps={{ htmlInput: { min: 0 } }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEdit(null)}>Cancel</Button>
          <Button variant="contained" onClick={saveEdit} disabled={editForm.name.trim().length < 2 || editForm.unitPrice === '' || !(Number(editForm.minStock) >= 0) || editForm.minStock === ''}>Save</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!adjust} onClose={() => setAdjust(null)} fullWidth maxWidth="xs">
        <DialogTitle>Adjust stock · {adjust?.name} (now {adjust?.stockQty})</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          <TextField type="number" label="Quantity (+ found, − lost / damaged)" value={adjQty} onChange={(e) => setAdjQty(e.target.value)} />
          <TextField label="Reason" value={adjReason} onChange={(e) => setAdjReason(e.target.value)} />
          <Typography variant="body2" color="text.secondary">For corrections only. Use a dealer purchase invoice to add bought stock.</Typography>
        </DialogContent>
        <DialogActions><Button onClick={() => setAdjust(null)}>Cancel</Button><Button variant="contained" disabled={!adjQty || adjReason.length < 3} onClick={doAdjust}>Save</Button></DialogActions>
      </Dialog>

      <HistoryDialog key={history?.id} part={history} onClose={() => setHistory(null)} />
    </Box>
  );
}
