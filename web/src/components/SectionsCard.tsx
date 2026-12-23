import { useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import EditIcon from '@mui/icons-material/EditOutlined';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import type { CustomerSection } from '../api/types';

/**
 * The sections or departments inside one customer, e.g. a university's Electronics, Chancellor and Accounts sections.
 * Everyone who raises a request, estimate or invoice can pick one; only the Service head adds or edits them.
 */
export function SectionsCard({ customerId, canEdit }: { customerId: string; canEdit: boolean }) {
  const { data, reload, error } = useFetch<CustomerSection[]>(`/customers/${customerId}/sections`);
  const [editing, setEditing] = useState<CustomerSection | null | undefined>(undefined); // undefined = closed, null = new
  const [name, setName] = useState('');
  const [incharge, setIncharge] = useState('');
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');

  const openDialog = (s: CustomerSection | null) => { setFormError(''); setName(s?.name ?? ''); setIncharge(s?.inchargeName ?? ''); setEditing(s); };

  const save = async () => {
    try {
      if (editing) await api.patch(`/customer-sections/${editing.id}`, { name: name.trim(), inchargeName: incharge.trim() });
      else await api.post(`/customers/${customerId}/sections`, { name: name.trim(), inchargeName: incharge.trim() || undefined });
      setEditing(undefined);
      await reload();
    } catch (e) { setFormError(errorMessage(e)); }
  };

  const toggle = async (s: CustomerSection) => {
    setActionError('');
    try { await api.patch(`/customer-sections/${s.id}`, { isActive: !s.isActive }); await reload(); } catch (e) { setActionError(errorMessage(e)); }
  };

  return (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>Sections / departments</Typography>
          {canEdit && <Button onClick={() => openDialog(null)}>Add section</Button>}
        </Box>
        {(error || actionError) && <Alert severity="error" sx={{ mb: 1 }} onClose={() => setActionError('')}>{error || actionError}</Alert>}
        {data?.length === 0 && (
          <Typography variant="body2" color="text.secondary">
            None yet. Add the customer's sections (for example Electronics section or Accounts section) so requests, estimates and invoices can say which one they are for.
            {!canEdit && ' The Service head can add them.'}
          </Typography>
        )}
        {!!data?.length && (
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead><TableRow><TableCell>Section</TableCell><TableCell>Incharge</TableCell><TableCell align="right">Requests</TableCell><TableCell align="right">Estimates</TableCell><TableCell align="right">Invoices</TableCell>{canEdit && <TableCell>Active</TableCell>}{canEdit && <TableCell />}</TableRow></TableHead>
              <TableBody>
                {data.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>{s.name}{!s.isActive && <Chip size="small" label="inactive" sx={{ ml: 1 }} />}</TableCell>
                    <TableCell>{s.inchargeName ?? '—'}</TableCell>
                    <TableCell align="right">{s._count?.tickets ?? 0}</TableCell>
                    <TableCell align="right">{s._count?.estimates ?? 0}</TableCell>
                    <TableCell align="right">{s._count?.invoices ?? 0}</TableCell>
                    {canEdit && <TableCell><Switch size="small" checked={s.isActive} onChange={() => toggle(s)} /></TableCell>}
                    {canEdit && <TableCell align="right"><Tooltip title="Edit"><IconButton size="small" onClick={() => openDialog(s)}><EditIcon fontSize="small" /></IconButton></Tooltip></TableCell>}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
      </CardContent>

      <Dialog open={editing !== undefined} onClose={() => setEditing(undefined)} fullWidth maxWidth="xs">
        <DialogTitle>{editing ? `Edit ${editing.name}` : 'Add section'}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {formError && <Alert severity="error">{formError}</Alert>}
          <TextField label="Section / department name" value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="e.g. Electronics Section" />
          <TextField label="Section / department incharge name" value={incharge} onChange={(e) => setIncharge(e.target.value)} helperText="Optional" error={incharge.trim().length === 1} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditing(undefined)}>Cancel</Button>
          <Button variant="contained" disabled={name.trim().length < 2 || incharge.trim().length === 1} onClick={save}>Save</Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}
