import { digits10, mobileInvalid, MOBILE_HINT } from '../utils/phone';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import EditIcon from '@mui/icons-material/EditOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { useAuth } from '../auth/AuthContext';
import { Pager } from '../components/Pager';
import { fmtMoney } from '../utils/format';
import type { Dealer, Paged } from '../api/types';

const blank = { name: '', contactPerson: '', mobile: '', email: '', gstin: '', address: '', city: '', creditDays: '0' };

export default function DealersPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'SUPER_ADMIN';
  const pager = usePager();
  const [search, setSearch] = useState('');
  const { data, reload, error } = useFetch<Paged<Dealer>>(`/dealers?${pager.query}&search=${encodeURIComponent(search)}`);
  const [editing, setEditing] = useState<Dealer | null | undefined>(undefined); // undefined = closed, null = new
  const [form, setForm] = useState(blank);
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');

  const openDialog = (d: Dealer | null) => {
    setFormError('');
    setForm(d ? { name: d.name, contactPerson: d.contactPerson ?? '', mobile: d.mobile ?? '', email: d.email ?? '', gstin: d.gstin ?? '', address: d.address ?? '', city: d.city ?? '', creditDays: String(d.creditDays) } : blank);
    setEditing(d);
  };

  const save = async () => {
    try {
      const v = (s: string) => (s.trim() === '' ? (editing ? null : undefined) : s.trim());
      const body = { name: form.name.trim(), contactPerson: v(form.contactPerson), mobile: v(form.mobile), email: v(form.email), address: v(form.address), city: v(form.city), creditDays: Number(form.creditDays) || 0 };
      if (editing) await api.patch(`/dealers/${editing.id}`, body);
      else await api.post('/dealers', body);
      setEditing(undefined);
      await reload();
    } catch (e) { setFormError(errorMessage(e)); }
  };

  const toggle = async (d: Dealer) => {
    setActionError('');
    try { await api.patch(`/dealers/${d.id}`, { isActive: !d.isActive }); await reload(); } catch (e) { setActionError(errorMessage(e)); }
  };

  const remove = async (d: Dealer) => {
    if (!confirm(`Delete ${d.name}?`)) return;
    setActionError('');
    try { await api.delete(`/dealers/${d.id}`); await reload(); } catch (e) { setActionError(errorMessage(e)); }
  };

  const f = (k: keyof typeof blank, lbl: string, extra?: object) => (
    <TextField label={lbl} value={form[k]} onChange={(e) => setForm({ ...form, [k]: k === 'gstin' ? e.target.value.toUpperCase() : e.target.value })} {...extra} />
  );

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        <Typography variant="h5" fontWeight={600} sx={{ flexGrow: 1 }}>Dealers</Typography>
        <Button component={RouterLink} to="/purchases" variant="outlined">Purchase invoices</Button>
        <Button variant="contained" onClick={() => openDialog(null)}>Add dealer</Button>
      </Box>
      <TextField size="small" label="Search name / mobile" value={search} onChange={(e) => { setSearch(e.target.value); pager.reset(); }} sx={{ maxWidth: 360 }} />
      {(error || actionError) && <Alert severity="error" onClose={() => setActionError('')}>{error || actionError}</Alert>}
      <Card sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow><TableCell>Dealer</TableCell><TableCell>Contact</TableCell><TableCell>City</TableCell><TableCell align="right">Credit</TableCell><TableCell align="right">Payable</TableCell><TableCell align="right">Purchases</TableCell><TableCell align="right">Actions</TableCell></TableRow>
          </TableHead>
          <TableBody>
            {data?.items.map((d) => (
              <TableRow key={d.id}>
                <TableCell>{d.name}{!d.isActive && <Chip size="small" label="inactive" sx={{ ml: 1 }} />}</TableCell>
                <TableCell>{[d.contactPerson, d.mobile].filter(Boolean).join(' · ') || '—'}</TableCell>
                <TableCell>{d.city ?? '—'}</TableCell>
                <TableCell align="right">{d.creditDays ? `${d.creditDays} days` : 'On purchase'}</TableCell>
                <TableCell align="right" sx={{ color: d.overduePayable ? 'error.main' : undefined, fontWeight: d.payable ? 600 : undefined }}>
                  {d.payable ? fmtMoney(d.payable) : '—'}
                  {!!d.overduePayable && <Typography variant="caption" display="block">{fmtMoney(d.overduePayable)} overdue</Typography>}
                </TableCell>
                <TableCell align="right">{d._count?.purchases ?? 0}</TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                  <Button size="small" onClick={() => toggle(d)}>{d.isActive ? 'Deactivate' : 'Activate'}</Button>
                  <Tooltip title="Edit"><IconButton size="small" onClick={() => openDialog(d)}><EditIcon fontSize="small" /></IconButton></Tooltip>
                  {isAdmin && (
                    <Tooltip title={d.canDelete ? 'Delete' : 'Has purchase invoices, so it cannot be deleted'}>
                      <span><IconButton size="small" color="error" disabled={!d.canDelete} onClick={() => remove(d)}><DeleteIcon fontSize="small" /></IconButton></span>
                    </Tooltip>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {data?.items.length === 0 && <TableRow><TableCell colSpan={7} align="center">No dealers yet</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Pager pager={pager} total={data?.total ?? 0} />
      </Card>

      <Dialog open={editing !== undefined} onClose={() => setEditing(undefined)} fullWidth maxWidth="sm">
        <DialogTitle>{editing ? `Edit ${editing.name}` : 'Add dealer'}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {formError && <Alert severity="error">{formError}</Alert>}
          {f('name', 'Dealer name')}
          {f('contactPerson', 'Contact person')}
          {f('mobile', 'Mobile', { inputProps: { maxLength: 10, inputMode: 'numeric' }, onChange: (e: { target: { value: string } }) => setForm({ ...form, mobile: digits10(e.target.value) }), error: mobileInvalid(form.mobile), helperText: MOBILE_HINT })}
          {f('email', 'Email')}
          {f('address', 'Address')}
          {f('city', 'City')}
          {f('creditDays', 'Credit period (days)', { type: 'number', inputProps: { min: 0, max: 365 }, helperText: 'How long the dealer gives us to pay. Purchases fall due this many days after the invoice date; you are alerted once one is overdue. 0 = pay at purchase.' })}
        </DialogContent>
        <DialogActions><Button onClick={() => setEditing(undefined)}>Cancel</Button><Button variant="contained" disabled={form.name.trim().length < 2 || mobileInvalid(form.mobile)} onClick={save}>Save</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
