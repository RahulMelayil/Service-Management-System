import { useEffect, useState } from 'react';
import dayjs from 'dayjs';
import {
  Alert, Box, Button, Card, CardContent, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { api, errorMessage } from '../api/client';
import type { EngineerLoad, ExternalRepairRow, HandoverRow, RepairStatus, ServiceCentre, TicketDetail, WarrantyStatus } from '../api/types';
import { fmtDate, fmtDateTime, fmtMoney } from '../utils/format';

/** Each step of a part's journey, in plain words. */
const REPAIR_LABEL: Record<RepairStatus, string> = {
  SENT: 'Sent', IN_REPAIR: 'In repair', REPAIRED: 'Repaired', REPLACED: 'Replaced', REJECTED: 'Rejected by centre', RECEIVED_BACK: 'Received back',
};
const REPAIR_COLOR: Record<RepairStatus, 'default' | 'info' | 'warning' | 'success' | 'error'> = {
  SENT: 'info', IN_REPAIR: 'warning', REPAIRED: 'success', REPLACED: 'success', REJECTED: 'error', RECEIVED_BACK: 'default',
};
export const repairLabel = (s: RepairStatus) => REPAIR_LABEL[s];
export const repairColor = (s: RepairStatus) => REPAIR_COLOR[s];
export const WARRANTY_LABEL: Record<WarrantyStatus, string> = { IN_WARRANTY: 'In warranty', OUT_OF_WARRANTY: 'Out of warranty' };
export const REPAIR_STATUSES: RepairStatus[] = ['SENT', 'IN_REPAIR', 'REPAIRED', 'REPLACED', 'REJECTED', 'RECEIVED_BACK'];

// ======================= handing a call to another engineer =======================

/**
 * An engineer asks for the call to be passed on; only the Service head decides and picks who takes it.
 * The panel shows nothing when there is no request and nobody who could make one.
 */
export function HandoverPanel({ t, isManager, isAssignee, onChange }: { t: TicketDetail; isManager: boolean; isAssignee: boolean; onChange: () => void }) {
  const open = ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'].includes(t.status);
  const pending = t.handovers.find((h) => h.status === 'PENDING');
  const canRequest = isAssignee && open && !pending;
  const [dialog, setDialog] = useState<'' | 'request' | 'approve' | 'reject'>('');
  const [reason, setReason] = useState('');
  const [suggest, setSuggest] = useState('');
  const [engineerId, setEngineerId] = useState('');
  const [note, setNote] = useState('');
  const [engineers, setEngineers] = useState<EngineerLoad[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (dialog === 'request' || dialog === 'approve') {
      api.get<EngineerLoad[]>('/users/engineers').then((r) => setEngineers(r.data.filter((e) => e.id !== t.assignedTo?.id))).catch(() => setEngineers([]));
    }
    if (dialog === 'approve' && pending?.suggestedTo) setEngineerId(pending.suggestedTo.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog]);

  if (t.handovers.length === 0 && !canRequest) return null;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setErr('');
    try { await fn(); setDialog(''); setReason(''); setNote(''); onChange(); } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Card>
      <CardContent sx={{ display: 'grid', gap: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>Handover</Typography>
          {canRequest && <Button size="small" variant="outlined" onClick={() => { setErr(''); setDialog('request'); }}>Ask to hand over this call</Button>}
        </Box>

        {pending && (
          <Alert
            severity="warning"
            action={isManager && (
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button size="small" variant="contained" onClick={() => { setErr(''); setNote(''); setDialog('approve'); }}>Approve</Button>
                <Button size="small" color="inherit" onClick={() => { setErr(''); setNote(''); setDialog('reject'); }}>Decline</Button>
              </Box>
            )}
          >
            <b>{pending.requestedBy.name}</b> asked to hand this call over{pending.suggestedTo ? ` (suggests ${pending.suggestedTo.name})` : ''}: {pending.reason}
            {!isManager && <Typography variant="caption" display="block">Waiting for the Service head to decide. Carry on with the call until then.</Typography>}
          </Alert>
        )}

        {t.handovers.filter((h) => h.status !== 'PENDING').map((h: HandoverRow) => (
          <Typography key={h.id} variant="body2" color="text.secondary">
            {fmtDateTime(h.createdAt)} · {h.requestedBy.name}: “{h.reason}” →{' '}
            <b>{h.status === 'APPROVED' ? `handed to ${h.newEngineer?.name ?? '—'}` : 'declined'}</b>
            {h.decidedBy ? ` by ${h.decidedBy.name}` : ''}{h.decisionNote ? ` (${h.decisionNote})` : ''}
          </Typography>
        ))}
      </CardContent>

      <Dialog open={dialog === 'request'} onClose={() => setDialog('')} fullWidth maxWidth="xs">
        <DialogTitle>Ask to hand over {t.ticketNo}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {err && <Alert severity="error">{err}</Alert>}
          <Typography variant="body2" color="text.secondary">The Service head decides who takes the call. It stays with you until then.</Typography>
          <TextField label="Why?" value={reason} onChange={(e) => setReason(e.target.value)} multiline minRows={2} autoFocus />
          <TextField select label="Who could take it? (optional)" value={suggest} onChange={(e) => setSuggest(e.target.value)}>
            <MenuItem value="">No preference</MenuItem>
            {engineers.map((e) => <MenuItem key={e.id} value={e.id}>{e.name} · {e.openTickets} open</MenuItem>)}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog('')}>Cancel</Button>
          <Button variant="contained" disabled={busy || reason.trim().length < 3} onClick={() => run(() => api.post(`/tickets/${t.id}/handover-request`, { reason: reason.trim(), suggestedToId: suggest || undefined }))}>
            Send request
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === 'approve'} onClose={() => setDialog('')} fullWidth maxWidth="xs">
        <DialogTitle>Hand {t.ticketNo} over</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {err && <Alert severity="error">{err}</Alert>}
          <Typography variant="body2" color="text.secondary">The call goes to the engineer you choose and starts again as "Assigned".</Typography>
          <TextField select label="New engineer" value={engineerId} onChange={(e) => setEngineerId(e.target.value)}>
            {engineers.map((e) => <MenuItem key={e.id} value={e.id}>{e.name} · {e.openTickets} open{e.skills.length ? ` · ${e.skills.join(', ')}` : ''}{pending?.suggestedTo?.id === e.id ? ' (suggested)' : ''}</MenuItem>)}
          </TextField>
          <TextField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog('')}>Cancel</Button>
          <Button variant="contained" disabled={busy || !engineerId || !pending} onClick={() => run(() => api.post(`/handovers/${pending!.id}/approve`, { engineerId, note: note.trim() || undefined }))}>Approve and hand over</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === 'reject'} onClose={() => setDialog('')} fullWidth maxWidth="xs">
        <DialogTitle>Decline the handover</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {err && <Alert severity="error">{err}</Alert>}
          <TextField label="Message to the engineer (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog('')}>Cancel</Button>
          <Button variant="contained" color="warning" disabled={busy || !pending} onClick={() => run(() => api.post(`/handovers/${pending!.id}/reject`, { note: note.trim() || undefined }))}>Decline</Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}

// ======================= parts sent to an outside service centre =======================

/** Components of this request sent to an authorised service centre: warranty or not, and where each one has got to. */
export function ServiceCentrePanel({ t, canWork, onChange }: { t: TicketDetail; canWork: boolean; onChange: () => void }) {
  const [dialog, setDialog] = useState<'' | 'send' | 'update'>('');
  const [centres, setCentres] = useState<Pick<ServiceCentre, 'id' | 'name' | 'authorisedFor' | 'city'>[]>([]);
  const [editing, setEditing] = useState<ExternalRepairRow | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // sending
  const guess: WarrantyStatus = t.serviceType === 'WARRANTY' || (t.asset?.warrantyEnd ? dayjs(t.asset.warrantyEnd).isAfter(dayjs()) : false) ? 'IN_WARRANTY' : 'OUT_OF_WARRANTY';
  const [f, setF] = useState({ serviceCentreId: '', component: '', serialNo: '', warrantyStatus: guess, warrantyNote: '', expectedBackAt: '', centreRefNo: '', notes: '' });
  // updating
  const [u, setU] = useState({ status: 'SENT' as RepairStatus, centreRefNo: '', replacementSerialNo: '', expectedBackAt: '', centreCost: '', chargeToCustomer: false, warrantyStatus: 'IN_WARRANTY' as WarrantyStatus, notes: '' });

  useEffect(() => {
    if (dialog === 'send') api.get<typeof centres>('/service-centres/active').then((r) => setCentres(r.data)).catch(() => setCentres([]));
  }, [dialog]);

  if (t.externalRepairs.length === 0 && !canWork) return null;

  const openSend = () => {
    setErr('');
    const warrantyNote = t.asset?.warrantyEnd ? `Warranty till ${fmtDate(t.asset.warrantyEnd)}` : '';
    setF({ serviceCentreId: '', component: '', serialNo: t.serialNo ?? '', warrantyStatus: guess, warrantyNote, expectedBackAt: '', centreRefNo: '', notes: '' });
    setDialog('send');
  };
  const openUpdate = (r: ExternalRepairRow) => {
    setErr('');
    setEditing(r);
    setU({
      status: r.status, centreRefNo: r.centreRefNo ?? '', replacementSerialNo: r.replacementSerialNo ?? '', expectedBackAt: r.expectedBackAt ? dayjs(r.expectedBackAt).format('YYYY-MM-DD') : '',
      centreCost: r.centreCost ?? '', chargeToCustomer: r.chargeToCustomer, warrantyStatus: r.warrantyStatus, notes: r.notes ?? '',
    });
    setDialog('update');
  };

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setErr('');
    try { await fn(); setDialog(''); onChange(); } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Card>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>Sent to service centre</Typography>
          {canWork && !['CLOSED', 'INVOICED', 'CANCELLED'].includes(t.status) && <Button onClick={openSend}>Send a part out</Button>}
        </Box>
        {t.externalRepairs.length === 0 && (
          <Typography variant="body2" color="text.secondary">Nothing sent out. If a component is covered by warranty, send it to the authorised service centre from here and track it until it is back.</Typography>
        )}
        {t.externalRepairs.length > 0 && (
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow><TableCell>Component</TableCell><TableCell>Service centre</TableCell><TableCell>Warranty</TableCell><TableCell>Status</TableCell><TableCell>Sent</TableCell><TableCell>Expected</TableCell><TableCell /></TableRow>
              </TableHead>
              <TableBody>
                {t.externalRepairs.map((r) => {
                  const away = ['SENT', 'IN_REPAIR', 'REPAIRED', 'REPLACED', 'REJECTED'].includes(r.status);
                  const days = dayjs(r.receivedBackAt ?? undefined).diff(dayjs(r.sentAt), 'day');
                  return (
                    <TableRow key={r.id}>
                      <TableCell>
                        <b>{r.component}</b>
                        {r.serialNo && <Typography variant="caption" display="block" color="text.secondary">S/N {r.serialNo}</Typography>}
                        {r.replacementSerialNo && <Typography variant="caption" display="block" color="success.main">Replacement S/N {r.replacementSerialNo}</Typography>}
                      </TableCell>
                      <TableCell>{r.serviceCentre.name}{r.centreRefNo && <Typography variant="caption" display="block" color="text.secondary">Ref {r.centreRefNo}</Typography>}</TableCell>
                      <TableCell>
                        <Chip size="small" color={r.warrantyStatus === 'IN_WARRANTY' ? 'success' : 'warning'} variant="outlined" label={WARRANTY_LABEL[r.warrantyStatus]} />
                        {r.warrantyNote && <Typography variant="caption" display="block" color="text.secondary">{r.warrantyNote}</Typography>}
                        {r.centreCost != null && <Typography variant="caption" display="block">Centre charged {fmtMoney(r.centreCost)}{r.chargeToCustomer ? ' (to customer)' : ''}</Typography>}
                      </TableCell>
                      <TableCell><Chip size="small" color={REPAIR_COLOR[r.status]} label={REPAIR_LABEL[r.status]} /></TableCell>
                      <TableCell>{fmtDate(r.sentAt)}<Typography variant="caption" display="block" color="text.secondary">{away ? `${days}d away` : `back after ${days}d`}</Typography></TableCell>
                      <TableCell sx={{ color: away && r.expectedBackAt && dayjs(r.expectedBackAt).isBefore(dayjs(), 'day') ? 'error.main' : undefined }}>{fmtDate(r.expectedBackAt)}</TableCell>
                      <TableCell align="right">{canWork && <Button size="small" onClick={() => openUpdate(r)}>Update</Button>}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Box>
        )}
      </CardContent>

      <Dialog open={dialog === 'send'} onClose={() => setDialog('')} fullWidth maxWidth="sm">
        <DialogTitle>Send a part to a service centre</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {err && <Alert severity="error">{err}</Alert>}
          <TextField select label="Service centre" value={f.serviceCentreId} onChange={(e) => setF({ ...f, serviceCentreId: e.target.value })} helperText={centres.length === 0 ? 'No service centres yet. The Service head adds them on the Service centres page.' : undefined}>
            {centres.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}{c.city ? ` · ${c.city}` : ''}{c.authorisedFor ? ` · ${c.authorisedFor}` : ''}</MenuItem>)}
          </TextField>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1.4fr 1fr' } }}>
            <TextField label="Component" placeholder="e.g. Motherboard" value={f.component} onChange={(e) => setF({ ...f, component: e.target.value })} />
            <TextField label="Component serial no." value={f.serialNo} onChange={(e) => setF({ ...f, serialNo: e.target.value })} />
          </Box>
          <TextField select label="Warranty" value={f.warrantyStatus} onChange={(e) => setF({ ...f, warrantyStatus: e.target.value as WarrantyStatus })}
            helperText={t.asset?.warrantyEnd ? `On our records this product's warranty ${dayjs(t.asset.warrantyEnd).isAfter(dayjs()) ? 'runs till' : 'ended on'} ${fmtDate(t.asset.warrantyEnd)}.` : undefined}>
            <MenuItem value="IN_WARRANTY">In warranty</MenuItem>
            <MenuItem value="OUT_OF_WARRANTY">Out of warranty</MenuItem>
          </TextField>
          <TextField label="Warranty details" placeholder="e.g. Till 12 Mar 2027 on invoice NIB26-27/9" value={f.warrantyNote} onChange={(e) => setF({ ...f, warrantyNote: e.target.value })} />
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <TextField type="date" label="Expected back" value={f.expectedBackAt} onChange={(e) => setF({ ...f, expectedBackAt: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField label="Centre's job / RMA no." value={f.centreRefNo} onChange={(e) => setF({ ...f, centreRefNo: e.target.value })} />
          </Box>
          <TextField label="Notes" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} multiline minRows={2} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog('')}>Cancel</Button>
          <Button variant="contained" disabled={busy || !f.serviceCentreId || f.component.trim().length < 2}
            onClick={() => run(() => api.post(`/tickets/${t.id}/external-repairs`, {
              serviceCentreId: f.serviceCentreId, component: f.component.trim(), serialNo: f.serialNo.trim() || undefined, warrantyStatus: f.warrantyStatus,
              warrantyNote: f.warrantyNote.trim() || undefined, expectedBackAt: f.expectedBackAt || undefined, centreRefNo: f.centreRefNo.trim() || undefined, notes: f.notes.trim() || undefined,
            }))}>
            Send
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === 'update'} onClose={() => setDialog('')} fullWidth maxWidth="sm">
        <DialogTitle>{editing?.component} · {editing?.serviceCentre.name}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {err && <Alert severity="error">{err}</Alert>}
          <TextField select label="Where is it now?" value={u.status} onChange={(e) => setU({ ...u, status: e.target.value as RepairStatus })}>
            {REPAIR_STATUSES.map((s) => <MenuItem key={s} value={s}>{REPAIR_LABEL[s]}</MenuItem>)}
          </TextField>
          <TextField select label="Warranty" value={u.warrantyStatus} onChange={(e) => setU({ ...u, warrantyStatus: e.target.value as WarrantyStatus })}
            helperText="Change this if the centre decides it is not covered.">
            <MenuItem value="IN_WARRANTY">In warranty</MenuItem>
            <MenuItem value="OUT_OF_WARRANTY">Out of warranty</MenuItem>
          </TextField>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <TextField label="Centre's job / RMA no." value={u.centreRefNo} onChange={(e) => setU({ ...u, centreRefNo: e.target.value })} />
            <TextField type="date" label="Expected back" value={u.expectedBackAt} onChange={(e) => setU({ ...u, expectedBackAt: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          </Box>
          {(u.status === 'REPLACED' || u.replacementSerialNo) && <TextField label="Replacement serial no." value={u.replacementSerialNo} onChange={(e) => setU({ ...u, replacementSerialNo: e.target.value })} />}
          {u.warrantyStatus === 'OUT_OF_WARRANTY' && (
            <Box sx={{ display: 'grid', gap: 1 }}>
              <TextField type="number" label="What the centre charged us (₹)" value={u.centreCost} onChange={(e) => setU({ ...u, centreCost: e.target.value })} />
              <FormControlLabel control={<Checkbox checked={u.chargeToCustomer} onChange={(e) => setU({ ...u, chargeToCustomer: e.target.checked })} />} label="Charge this to the customer" />
            </Box>
          )}
          <TextField label="Notes" value={u.notes} onChange={(e) => setU({ ...u, notes: e.target.value })} multiline minRows={2} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog('')}>Cancel</Button>
          <Button variant="contained" disabled={busy}
            onClick={() => run(() => api.patch(`/external-repairs/${editing!.id}`, {
              status: u.status, warrantyStatus: u.warrantyStatus, centreRefNo: u.centreRefNo, replacementSerialNo: u.replacementSerialNo,
              expectedBackAt: u.expectedBackAt || null, centreCost: u.warrantyStatus === 'OUT_OF_WARRANTY' && u.centreCost !== '' ? Number(u.centreCost) : null,
              chargeToCustomer: u.warrantyStatus === 'OUT_OF_WARRANTY' && u.chargeToCustomer, notes: u.notes,
            }))}>
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  );
}

