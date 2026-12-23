import { useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Switch, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import EditIcon from '@mui/icons-material/EditOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { useAuth } from '../auth/AuthContext';
import { Pager } from '../components/Pager';
import { REPAIR_STATUSES, WARRANTY_LABEL, repairColor, repairLabel } from '../components/TicketPanels';
import type { ExternalRepairRow, Paged, ServiceCentre } from '../api/types';
import { digits10, mobileInvalid, MOBILE_HINT } from '../utils/phone';
import { fmtDate, fmtMoney } from '../utils/format';

const blank = { name: '', contactPerson: '', mobile: '', email: '', address: '', city: '', authorisedFor: '' };

/** Every component sent out and where it is: warranty or not, how long it has been away, who has it. */
function PartsAtCentres() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const pager = usePager();
  const [view, setView] = useState(searchParams.get('view') === 'atCentre' ? 'atCentre' : ''); // the alerts link here
  const [status, setStatus] = useState('');
  const [warranty, setWarranty] = useState('');
  const [search, setSearch] = useState('');
  const qs = new URLSearchParams({ page: String(pager.page + 1), limit: String(pager.limit) });
  if (status) qs.set('status', status);
  else if (view) qs.set('view', view);
  if (warranty) qs.set('warrantyStatus', warranty);
  if (search.trim()) qs.set('search', search.trim());
  const { data, error } = useFetch<Paged<ExternalRepairRow>>(`/external-repairs?${qs}`);

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        <TextField label="Search part / request / customer / centre" value={search} onChange={(e) => { setSearch(e.target.value); pager.reset(); }} sx={{ minWidth: 300 }} />
        <TextField select label="Show" value={status ? `s:${status}` : view} onChange={(e) => { const v = e.target.value; if (v.startsWith('s:')) { setStatus(v.slice(2)); setView(''); } else { setStatus(''); setView(v); } pager.reset(); }} sx={{ minWidth: 200 }}>
          <MenuItem value="">Everything</MenuItem>
          <MenuItem value="atCentre">Still at the centre</MenuItem>
          {REPAIR_STATUSES.map((s) => <MenuItem key={s} value={`s:${s}`}>{repairLabel(s)}</MenuItem>)}
        </TextField>
        <TextField select label="Warranty" value={warranty} onChange={(e) => { setWarranty(e.target.value); pager.reset(); }} sx={{ minWidth: 170 }}>
          <MenuItem value="">All</MenuItem>
          <MenuItem value="IN_WARRANTY">In warranty</MenuItem>
          <MenuItem value="OUT_OF_WARRANTY">Out of warranty</MenuItem>
        </TextField>
      </Box>
      {error && <Alert severity="error">{error}</Alert>}
      <Card sx={{ overflowX: 'auto' }}>
        <Table>
          <TableHead>
            <TableRow><TableCell>Request</TableCell><TableCell>Customer</TableCell><TableCell>Component</TableCell><TableCell>Service centre</TableCell><TableCell>Warranty</TableCell><TableCell>Status</TableCell><TableCell>Sent</TableCell><TableCell>Away</TableCell><TableCell>Expected</TableCell><TableCell align="right">Centre cost</TableCell></TableRow>
          </TableHead>
          <TableBody>
            {data?.items.map((r) => (
              <TableRow key={r.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/tickets/${r.ticketId}`)}>
                <TableCell sx={{ fontWeight: 600 }}>{r.ticket?.ticketNo}</TableCell>
                <TableCell>{r.ticket?.customer.name}</TableCell>
                <TableCell><b>{r.component}</b>{r.serialNo && <Typography variant="caption" display="block" color="text.secondary">S/N {r.serialNo}</Typography>}</TableCell>
                <TableCell>{r.serviceCentre.name}{r.centreRefNo && <Typography variant="caption" display="block" color="text.secondary">Ref {r.centreRefNo}</Typography>}</TableCell>
                <TableCell><Chip size="small" variant="outlined" color={r.warrantyStatus === 'IN_WARRANTY' ? 'success' : 'warning'} label={WARRANTY_LABEL[r.warrantyStatus]} /></TableCell>
                <TableCell><Chip size="small" color={repairColor(r.status)} label={repairLabel(r.status)} /></TableCell>
                <TableCell>{fmtDate(r.sentAt)}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap', color: r.overdue ? 'error.main' : undefined, fontWeight: r.overdue ? 700 : undefined }}>{r.daysAway} d{r.overdue ? ' · overdue' : ''}</TableCell>
                <TableCell>{fmtDate(r.expectedBackAt)}</TableCell>
                <TableCell align="right">{r.centreCost != null ? fmtMoney(r.centreCost) : '—'}</TableCell>
              </TableRow>
            ))}
            {data?.items.length === 0 && <TableRow><TableCell colSpan={10} align="center" sx={{ py: 4 }}>Nothing sent out yet. Send a part from the request it belongs to.</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Pager pager={pager} total={data?.total ?? 0} />
      </Card>
    </Box>
  );
}

function Centres() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'SUPER_ADMIN';
  const pager = usePager();
  const [search, setSearch] = useState('');
  const { data, reload, error } = useFetch<Paged<ServiceCentre>>(`/service-centres?page=${pager.page + 1}&limit=${pager.limit}&search=${encodeURIComponent(search)}`);
  const [editing, setEditing] = useState<ServiceCentre | null | undefined>(undefined);
  const [form, setForm] = useState(blank);
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');

  const openDialog = (c: ServiceCentre | null) => {
    setFormError('');
    setForm(c ? { name: c.name, contactPerson: c.contactPerson ?? '', mobile: c.mobile ?? '', email: c.email ?? '', address: c.address ?? '', city: c.city ?? '', authorisedFor: c.authorisedFor ?? '' } : blank);
    setEditing(c);
  };
  const save = async () => {
    try {
      const v = (s: string) => (s.trim() === '' ? (editing ? null : undefined) : s.trim());
      const body = { name: form.name.trim(), contactPerson: v(form.contactPerson), mobile: v(form.mobile), email: v(form.email), address: v(form.address), city: v(form.city), authorisedFor: v(form.authorisedFor) };
      if (editing) await api.patch(`/service-centres/${editing.id}`, body);
      else await api.post('/service-centres', body);
      setEditing(undefined);
      await reload();
    } catch (e) { setFormError(errorMessage(e)); }
  };
  const toggle = async (c: ServiceCentre) => {
    setActionError('');
    try { await api.patch(`/service-centres/${c.id}`, { isActive: !c.isActive }); await reload(); } catch (e) { setActionError(errorMessage(e)); }
  };
  const remove = async (c: ServiceCentre) => {
    if (!confirm(`Delete ${c.name}?`)) return;
    setActionError('');
    try { await api.delete(`/service-centres/${c.id}`); await reload(); } catch (e) { setActionError(errorMessage(e)); }
  };
  const f = (k: keyof typeof blank, lbl: string, extra?: object) => <TextField label={lbl} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} {...extra} />;

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
        <TextField label="Search name / city / brand" value={search} onChange={(e) => { setSearch(e.target.value); pager.reset(); }} sx={{ minWidth: 280 }} />
        <Box sx={{ flexGrow: 1 }} />
        <Button variant="contained" onClick={() => openDialog(null)}>Add service centre</Button>
      </Box>
      {(error || actionError) && <Alert severity="error" onClose={() => setActionError('')}>{error || actionError}</Alert>}
      <Card sx={{ overflowX: 'auto' }}>
        <Table>
          <TableHead><TableRow><TableCell>Service centre</TableCell><TableCell>Contact</TableCell><TableCell>City</TableCell><TableCell>Authorised for</TableCell><TableCell align="right">Parts there now</TableCell><TableCell>Active</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
          <TableBody>
            {data?.items.map((c) => (
              <TableRow key={c.id}>
                <TableCell sx={{ fontWeight: 600 }}>{c.name}{!c.isActive && <Chip size="small" label="inactive" sx={{ ml: 1 }} />}</TableCell>
                <TableCell>{[c.contactPerson, c.mobile].filter(Boolean).join(' · ') || '—'}</TableCell>
                <TableCell>{c.city ?? '—'}</TableCell>
                <TableCell>{c.authorisedFor ?? '—'}</TableCell>
                <TableCell align="right">{c.atCentre ?? 0}</TableCell>
                <TableCell><Switch size="small" checked={c.isActive} onChange={() => toggle(c)} /></TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                  <Tooltip title="Edit"><IconButton size="small" onClick={() => openDialog(c)}><EditIcon fontSize="small" /></IconButton></Tooltip>
                  {isAdmin && (
                    <Tooltip title={c.canDelete ? 'Delete' : 'Has jobs on record. Mark it inactive instead.'}>
                      <span><IconButton size="small" color="error" disabled={!c.canDelete} onClick={() => remove(c)}><DeleteIcon fontSize="small" /></IconButton></span>
                    </Tooltip>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {data?.items.length === 0 && <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4 }}>No service centres yet</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Pager pager={pager} total={data?.total ?? 0} />
      </Card>

      <Dialog open={editing !== undefined} onClose={() => setEditing(undefined)} fullWidth maxWidth="sm">
        <DialogTitle>{editing ? `Edit ${editing.name}` : 'Add service centre'}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {formError && <Alert severity="error">{formError}</Alert>}
          {f('name', 'Name')}
          {f('authorisedFor', 'Authorised for', { placeholder: 'e.g. HP, Dell, Epson', helperText: 'The brands or products they service' })}
          {f('contactPerson', 'Contact person')}
          {f('mobile', 'Mobile', { inputProps: { maxLength: 10, inputMode: 'numeric' }, onChange: (e: { target: { value: string } }) => setForm({ ...form, mobile: digits10(e.target.value) }), error: mobileInvalid(form.mobile), helperText: MOBILE_HINT })}
          {f('email', 'Email')}
          {f('address', 'Address')}
          {f('city', 'City')}
        </DialogContent>
        <DialogActions><Button onClick={() => setEditing(undefined)}>Cancel</Button><Button variant="contained" disabled={form.name.trim().length < 2 || mobileInvalid(form.mobile)} onClick={save}>Save</Button></DialogActions>
      </Dialog>
    </Box>
  );
}

export default function ServiceCentresPage() {
  const [tab, setTab] = useState(0);
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Typography variant="h5">Service centres</Typography>
      <Typography color="text.secondary">
        Components sent to an authorised service centre for warranty or repair, and where each one is. To send a part out, open the customer's request and use "Send a part out".{' '}
        <RouterLink to="/tickets">Go to requests</RouterLink>
      </Typography>
      <Tabs value={tab} onChange={(_, v) => setTab(v)}>
        <Tab label="Parts sent out" />
        <Tab label="Service centres" />
      </Tabs>
      {tab === 0 ? <PartsAtCentres /> : <Centres />}
    </Box>
  );
}
