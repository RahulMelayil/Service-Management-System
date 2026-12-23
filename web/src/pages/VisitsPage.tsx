import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { useAuth } from '../auth/AuthContext';
import { Pager } from '../components/Pager';
import type { Customer, Paged, UserRow, VisitRow } from '../api/types';
import { digits10, mobileInvalid, MOBILE_HINT } from '../utils/phone';
import { fmtDateTime } from '../utils/format';
import { mapUrl } from '../utils/requests';

type Pos = { lat: number; lng: number } | null;

/** Where the person is right now, if the browser lets us ask. Never blocks the visit: no location is simply recorded as none. */
function whereAmI(): Promise<Pos> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6 }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 60_000 },
    );
  });
}

const duration = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);

function Place({ lat, lng }: { lat: number | null; lng: number | null }) {
  const url = mapUrl(lat, lng);
  return url ? <a href={url} target="_blank" rel="noreferrer">Map</a> : <Typography component="span" variant="body2" color="text.disabled">no location</Typography>;
}

export default function VisitsPage() {
  const { hasRole } = useAuth();
  const manager = hasRole('SERVICE_HEAD'); // sees everyone's visits
  const pager = usePager();
  const [status, setStatus] = useState('');
  const [staffId, setStaffId] = useState('');
  const [search, setSearch] = useState('');
  const qs = new URLSearchParams({ page: String(pager.page + 1), limit: String(pager.limit) });
  if (status) qs.set('status', status);
  if (staffId && manager) qs.set('staffId', staffId);
  if (search.trim()) qs.set('search', search.trim());
  const { data, reload, error } = useFetch<Paged<VisitRow> & { outNow: number }>(`/visits?${qs}`);
  const { data: current, reload: reloadCurrent } = useFetch<VisitRow | null>('/visits/current');
  const { data: staff } = useFetch<Paged<UserRow>>(manager ? '/users?limit=100' : null);

  const [dialog, setDialog] = useState<'' | 'start' | 'end'>('');
  const [customerQuery, setCustomerQuery] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [f, setF] = useState({ prospectName: '', contactPerson: '', contactMobile: '', purpose: '', place: '', outcome: '', nextAction: '' });
  const [pos, setPos] = useState<Pos>(null);
  const [locating, setLocating] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { pager.reset(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [status, staffId, search]);

  useEffect(() => {
    if (dialog !== 'start') return;
    const h = setTimeout(() => api.get<Paged<Customer>>('/customers', { params: { search: customerQuery, limit: 15 } }).then((r) => setCustomers(r.data.items)).catch(() => undefined), 300);
    return () => clearTimeout(h);
  }, [customerQuery, dialog]);

  const open = async (which: 'start' | 'end') => {
    setErr('');
    setPos(null);
    if (which === 'start') { setCustomer(null); setF({ prospectName: '', contactPerson: '', contactMobile: '', purpose: '', place: '', outcome: '', nextAction: '' }); }
    else setF((x) => ({ ...x, outcome: '', nextAction: '' }));
    setDialog(which);
    setLocating(true);
    setPos(await whereAmI());
    setLocating(false);
  };

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setErr('');
    try { await fn(); setDialog(''); await Promise.all([reload(), reloadCurrent()]); } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  };

  const start = () => run(() => api.post('/visits', {
    customerId: customer?.id, prospectName: customer ? undefined : f.prospectName.trim() || undefined, contactPerson: f.contactPerson.trim() || undefined,
    contactMobile: f.contactMobile.trim() || undefined, purpose: f.purpose.trim(), place: f.place.trim() || undefined, lat: pos?.lat, lng: pos?.lng,
  }));
  const end = () => run(() => api.post(`/visits/${current!.id}/end`, { outcome: f.outcome.trim(), nextAction: f.nextAction.trim() || undefined, lat: pos?.lat, lng: pos?.lng }));
  const forceEnd = (v: VisitRow) => {
    const outcome = prompt(`End ${v.staff.name}'s visit. What should be recorded as the outcome?`, 'Closed by the Service head');
    if (outcome && outcome.trim().length >= 3) void run(() => api.post(`/visits/${v.id}/end`, { outcome: outcome.trim() }));
  };

  const who = (v: VisitRow) => (v.customer ? <RouterLink to={`/customers/${v.customer.id}`}>{v.customer.name}</RouterLink> : <>{v.prospectName} <Chip size="small" label="prospect" sx={{ ml: 0.5 }} /></>);

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Typography variant="h5" sx={{ flexGrow: 1 }}>Marketing visits</Typography>
        {!current && <Button variant="contained" onClick={() => open('start')}>Start a visit</Button>}
      </Box>
      <Typography color="text.secondary">
        Log each trip out to a customer or prospect. Starting and ending a visit records where you were, if your browser allows location.{manager ? ' You can see everyone\'s visits and who is out right now.' : ''}
      </Typography>

      {current && (
        <Card sx={{ borderLeft: '4px solid', borderLeftColor: 'success.main' }}>
          <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
            <Box sx={{ flexGrow: 1 }}>
              <Typography variant="subtitle1" fontWeight={700}>You are out: {current.customer?.name ?? current.prospectName}</Typography>
              <Typography variant="body2" color="text.secondary">Since {fmtDateTime(current.startedAt)} · {current.purpose}</Typography>
            </Box>
            <Button variant="contained" color="success" onClick={() => open('end')}>End visit</Button>
          </CardContent>
        </Card>
      )}

      {manager && !!data?.outNow && (
        <Alert severity="info" action={<Button size="small" color="inherit" onClick={() => setStatus('active')}>Show who</Button>}>{data.outNow} {data.outNow === 1 ? 'person is' : 'people are'} out on a visit right now.</Alert>
      )}

      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        <TextField label="Search" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ minWidth: 240 }} />
        <TextField select label="Show" value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 160 }}>
          <MenuItem value="">All visits</MenuItem>
          <MenuItem value="active">Out now</MenuItem>
          <MenuItem value="done">Finished</MenuItem>
        </TextField>
        {manager && (
          <TextField select label="Person" value={staffId} onChange={(e) => setStaffId(e.target.value)} sx={{ minWidth: 180 }}>
            <MenuItem value="">Everyone</MenuItem>
            {staff?.items.filter((u) => u.role !== 'CUSTOMER').map((u) => <MenuItem key={u.id} value={u.id}>{u.name}</MenuItem>)}
          </TextField>
        )}
      </Box>
      {error && <Alert severity="error">{error}</Alert>}

      <Card sx={{ overflowX: 'auto' }}>
        <Table>
          <TableHead>
            <TableRow>{manager && <TableCell>Who</TableCell>}<TableCell>Visited</TableCell><TableCell>Purpose</TableCell><TableCell>Started</TableCell><TableCell>Time</TableCell><TableCell>Location</TableCell><TableCell>Outcome</TableCell><TableCell /></TableRow>
          </TableHead>
          <TableBody>
            {data?.items.map((v) => (
              <TableRow key={v.id}>
                {manager && <TableCell sx={{ fontWeight: 600 }}>{v.staff.name}</TableCell>}
                <TableCell>
                  {who(v)}
                  {(v.contactPerson || v.contactMobile) && <Typography variant="caption" display="block" color="text.secondary">{[v.contactPerson, v.contactMobile].filter(Boolean).join(' · ')}</Typography>}
                </TableCell>
                <TableCell sx={{ maxWidth: 240 }}>{v.purpose}{v.place && <Typography variant="caption" display="block" color="text.secondary">{v.place}</Typography>}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(v.startedAt)}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{v.endedAt ? duration(v.minutes) : <Chip size="small" color="success" label={`Out · ${duration(v.minutes)}`} />}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  <Typography variant="caption" color="text.secondary">Start: </Typography><Place lat={v.startLat} lng={v.startLng} />
                  {v.endedAt && <><br /><Typography variant="caption" color="text.secondary">End: </Typography><Place lat={v.endLat} lng={v.endLng} /></>}
                </TableCell>
                <TableCell sx={{ maxWidth: 280 }}>
                  {v.outcome ?? '—'}
                  {v.nextAction && <Typography variant="caption" display="block" color="text.secondary">Next: {v.nextAction}</Typography>}
                </TableCell>
                <TableCell align="right">{manager && !v.endedAt && <Button size="small" onClick={() => forceEnd(v)}>End it</Button>}</TableCell>
              </TableRow>
            ))}
            {data?.items.length === 0 && <TableRow><TableCell colSpan={manager ? 8 : 7} align="center" sx={{ py: 4 }}>No visits yet</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Pager pager={pager} total={data?.total ?? 0} />
      </Card>

      <Dialog open={dialog === 'start'} onClose={() => setDialog('')} fullWidth maxWidth="sm">
        <DialogTitle>Start a visit</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {err && <Alert severity="error">{err}</Alert>}
          <Autocomplete options={customers} value={customer} onChange={(_, v) => setCustomer(v)} onInputChange={(_, v) => setCustomerQuery(v)}
            getOptionLabel={(c) => `${c.name} · ${c.mobile}`} isOptionEqualToValue={(a, b) => a.id === b.id} filterOptions={(x) => x}
            renderInput={(p) => <TextField {...p} label="An existing customer" />} />
          {!customer && <TextField label="Or a new person / company you are meeting" value={f.prospectName} onChange={(e) => setF({ ...f, prospectName: e.target.value })} />}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <TextField label="Contact person" value={f.contactPerson} onChange={(e) => setF({ ...f, contactPerson: e.target.value })} />
            <TextField label="Contact mobile" value={f.contactMobile} onChange={(e) => setF({ ...f, contactMobile: digits10(e.target.value) })} error={mobileInvalid(f.contactMobile)} helperText={MOBILE_HINT} slotProps={{ htmlInput: { maxLength: 10, inputMode: 'numeric' } }} />
          </Box>
          <TextField label="Purpose of the visit" value={f.purpose} onChange={(e) => setF({ ...f, purpose: e.target.value })} placeholder="e.g. Demo of billing software, AMC renewal discussion" />
          <TextField label="Place" value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} />
          <Typography variant="caption" color={pos ? 'success.main' : 'text.secondary'}>
            {locating ? 'Getting your location…' : pos ? `Location noted (${pos.lat}, ${pos.lng})` : 'Location not shared. The visit will be logged without it.'}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog('')}>Cancel</Button>
          <Button variant="contained" disabled={busy || locating || mobileInvalid(f.contactMobile) || f.purpose.trim().length < 3 || (!customer && f.prospectName.trim().length < 2)} onClick={start}>Start visit</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === 'end'} onClose={() => setDialog('')} fullWidth maxWidth="sm">
        <DialogTitle>End your visit</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {err && <Alert severity="error">{err}</Alert>}
          <TextField label="What came of it?" value={f.outcome} onChange={(e) => setF({ ...f, outcome: e.target.value })} multiline minRows={3} autoFocus placeholder="e.g. Interested; wants a quotation for 12 desktops" />
          <TextField label="Next step (optional)" value={f.nextAction} onChange={(e) => setF({ ...f, nextAction: e.target.value })} placeholder="e.g. Send an estimate by Friday" />
          <Typography variant="caption" color={pos ? 'success.main' : 'text.secondary'}>
            {locating ? 'Getting your location…' : pos ? `Location noted (${pos.lat}, ${pos.lng})` : 'Location not shared. The visit will end without it.'}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog('')}>Back</Button>
          <Button variant="contained" color="success" disabled={busy || locating || f.outcome.trim().length < 3} onClick={end}>End visit</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
