import { digits10, mobileInvalid, MOBILE_HINT } from '../utils/phone';
import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Switch,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import EditIcon from '@mui/icons-material/EditOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import type { CustomerBranch } from '../api/types';

const blank = { name: '', address: '', city: '', stateCode: '', gstin: '', contactName: '', contactMobile: '' };
type Form = typeof blank;

/**
 * A customer organisation's branches / sites. Staff manage them from the customer page (`customerId`),
 * customers manage their own from the portal (`mine`). Only an admin can delete, and only unused branches.
 */
export function BranchesCard({ customerId, mine, isAdmin, onChange }: { customerId?: string; mine?: boolean; isAdmin?: boolean; onChange?: () => void }) {
  const base = mine ? '/me/branches' : `/customers/${customerId}/branches`;
  const { data, reload, error } = useFetch<CustomerBranch[]>(base);
  const [editing, setEditing] = useState<CustomerBranch | null | undefined>(undefined); // undefined = closed, null = new
  const [form, setForm] = useState<Form>(blank);
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (editing === undefined) return;
    setFormError('');
    setForm(editing ? {
      name: editing.name, address: editing.address ?? '', city: editing.city ?? '', stateCode: editing.stateCode ?? '',
      gstin: editing.gstin ?? '', contactName: editing.contactName ?? '', contactMobile: editing.contactMobile ?? '',
    } : blank);
  }, [editing]);

  const done = async () => { await reload(); onChange?.(); };
  const patchUrl = (id: string) => (mine ? `/me/branches/${id}` : `/customer-branches/${id}`);

  const save = async () => {
    try {
      const clean = (v: string) => (v.trim() === '' ? (editing ? null : undefined) : v.trim());
      const body = {
        name: form.name.trim(),
        address: clean(form.address), city: clean(form.city),
        contactName: clean(form.contactName), contactMobile: clean(form.contactMobile),
      };
      if (editing) await api.patch(patchUrl(editing.id), body);
      else await api.post(base, body);
      setEditing(undefined);
      await done();
    } catch (e) { setFormError(errorMessage(e)); }
  };

  const toggle = async (b: CustomerBranch) => {
    setActionError('');
    try { await api.patch(patchUrl(b.id), { isActive: !b.isActive }); await done(); } catch (e) { setActionError(errorMessage(e)); }
  };

  const remove = async (b: CustomerBranch) => {
    if (!confirm(`Delete branch "${b.name}"?`)) return;
    setActionError('');
    try { await api.delete(`/customer-branches/${b.id}`); await done(); } catch (e) { setActionError(errorMessage(e)); }
  };

  const f = (k: keyof Form, label: string, extra?: object) => (
    <TextField label={label} value={form[k]} onChange={(e) => setForm({ ...form, [k]: k === 'gstin' ? e.target.value.toUpperCase() : e.target.value })} {...extra} />
  );

  return (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>Branches / locations</Typography>
          <Button onClick={() => setEditing(null)}>Add branch</Button>
        </Box>
        {(error || actionError) && <Alert severity="error" sx={{ mb: 1 }} onClose={() => setActionError('')}>{error || actionError}</Alert>}
        {data?.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            No branches yet. Add one for each location that raises service requests, so each request and invoice shows which branch it came from.
          </Typography>
        )}
        {!!data?.length && (
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow><TableCell>Branch</TableCell><TableCell>City</TableCell><TableCell>Contact</TableCell><TableCell align="right">Requests</TableCell><TableCell>Active</TableCell><TableCell /></TableRow>
              </TableHead>
              <TableBody>
                {data.map((b) => {
                  const used = (b._count?.assets ?? 0) + (b._count?.tickets ?? 0) + (b._count?.invoices ?? 0) > 0;
                  return (
                    <TableRow key={b.id}>
                      <TableCell>{b.name}{!b.isActive && <Chip size="small" label="inactive" sx={{ ml: 1 }} />}</TableCell>
                      <TableCell>{b.city ?? '—'}</TableCell>
                      <TableCell>{[b.contactName, b.contactMobile].filter(Boolean).join(' · ') || '—'}</TableCell>
                      <TableCell align="right">{b._count?.tickets ?? 0}</TableCell>
                      <TableCell><Switch size="small" checked={b.isActive} onChange={() => toggle(b)} /></TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Tooltip title="Edit"><IconButton size="small" onClick={() => setEditing(b)}><EditIcon fontSize="small" /></IconButton></Tooltip>
                        {isAdmin && (
                          <Tooltip title={used ? 'Has assets, requests or invoices. Mark it inactive instead.' : 'Delete'}>
                            <span><IconButton size="small" color="error" disabled={used} onClick={() => remove(b)}><DeleteIcon fontSize="small" /></IconButton></span>
                          </Tooltip>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Box>
        )}
      </CardContent>

      <Dialog open={editing !== undefined} onClose={() => setEditing(undefined)} fullWidth maxWidth="sm">
        <DialogTitle>{editing ? `Edit ${editing.name}` : 'Add branch'}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {formError && <Alert severity="error">{formError}</Alert>}
          {f('name', 'Branch name (e.g. Branch A)')}
          {f('address', 'Address')}
          {f('city', 'City')}
          {f('contactName', 'Contact person')}
          {f('contactMobile', 'Contact mobile', { inputProps: { maxLength: 10, inputMode: 'numeric' }, onChange: (e: { target: { value: string } }) => setForm({ ...form, contactMobile: digits10(e.target.value) }), error: mobileInvalid(form.contactMobile), helperText: MOBILE_HINT })}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditing(undefined)}>Cancel</Button>
          <Button variant="contained" onClick={save} disabled={form.name.trim().length < 2 || mobileInvalid(form.contactMobile)}>Save</Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}
