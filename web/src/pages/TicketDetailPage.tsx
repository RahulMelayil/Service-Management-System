import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
  Rating,
  Table,
  TableBody,
  TableCell,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import type { AxiosResponse } from 'axios';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { useAuth } from '../auth/AuthContext';
import type { ChargeType, EngineerLoad, TicketDetail } from '../api/types';
import { PaymentSplit, newPayRow, payRowsToPayments, payRowsTotal, type PayRow } from '../components/PaymentSplit';
import { modeLabel, paidByMode } from '../utils/payments';
import { PaymentTag, StatusChip } from '../components/StatusChip';
import { HandoverPanel, ServiceCentrePanel } from '../components/TicketPanels';
import { ageOf, serviceTypeLabel } from '../utils/requests';
import { fmtDateTime, fmtMoney, label } from '../utils/format';


/** What is left to collect: against the old job card if the request had one, otherwise against the bill entered at closing. */
const stillDue = (t: TicketDetail) => {
  if (t.invoice) return Math.max(0, Number(t.invoice.total) - Number(t.invoice.amountPaid));
  return t.closeBillAmount === null ? undefined : Math.max(0, Number(t.closeBillAmount) - t.totals.paid);
};

export default function TicketDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, hasRole, hasModule } = useAuth();
  const { data: t, setData, error, reload } = useFetch<TicketDetail>(`/tickets/${id}`);
  const [actionError, setActionError] = useState('');
  const [dialog, setDialog] = useState<'' | 'assign' | 'hold' | 'close' | 'charge' | 'payment' | 'cancel'>('');

  // dialog form state
  const [engineers, setEngineers] = useState<EngineerLoad[]>([]);
  const [engineerId, setEngineerId] = useState('');
  const [remarks, setRemarks] = useState('');
  const [chargeType, setChargeType] = useState<ChargeType>('LABOUR');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [resolution, setResolution] = useState('');
  const [billNo, setBillNo] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [cost, setCost] = useState('');
  const [payRows, setPayRows] = useState<PayRow[]>([newPayRow()]);

  const isManager = hasRole('SERVICE_HEAD');
  const isCustomer = user?.role === 'CUSTOMER'; // sees progress, and the receipt, never costs or service-centre details
  const isAssignee = user?.role === 'ENGINEER' && t?.assignedTo?.id === user.id;
  const canWork = isManager || isAssignee;
  const editable = !!t && canWork && ['IN_PROGRESS', 'ON_HOLD'].includes(t.status);

  useEffect(() => {
    if (dialog === 'assign') api.get<EngineerLoad[]>('/users/engineers').then((r) => setEngineers(r.data));
    if (dialog === 'close' && t) setPayRows([newPayRow('CASH', t.totals.balance > 0 ? String(t.totals.balance) : '')]);
    if (dialog === 'payment' && t) setPayRows([newPayRow('CASH', stillDue(t) ? String(stillDue(t)) : '')]);
    if (dialog === 'close' && t) { setBillNo(t.closeBillNo ?? ''); setBillAmount(t.closeBillAmount ? String(Number(t.closeBillAmount)) : ''); setCost(t.closeCost ? String(Number(t.closeCost)) : ''); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog]);

  // the amount has to be typed in, even when it is 0
  const amountEntered = payRows.some((r) => r.amount !== '') && payRows.every((r) => r.amount === '' || Number(r.amount) >= 0);

  const run = async (fn: () => Promise<AxiosResponse<TicketDetail>>) => {
    setActionError('');
    try {
      const res = await fn();
      setData(res.data);
      setDialog('');
      setRemarks('');
    } catch (e) {
      setActionError(errorMessage(e));
    }
  };

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!t) return <Typography>Loading…</Typography>;

  return (
    <Box sx={{ display: 'grid', gap: 2, maxWidth: 1100 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Typography variant="h5" fontWeight={600}>{t.ticketNo}</Typography>
        <StatusChip status={t.status} />
        <PaymentTag state={t.paymentState} />
        <Typography color="text.secondary">{label(t.priority)} priority · {serviceTypeLabel(t.serviceType)}</Typography>
        <Chip size="small" variant="outlined" label={`${['CLOSED', 'INVOICED', 'CANCELLED'].includes(t.status) ? 'Open for' : 'Age'} ${ageOf(t.createdAt, ['CLOSED', 'INVOICED', 'CANCELLED'].includes(t.status) ? t.closedAt : null).label}`} />
        {t.handovers.some((h) => h.status === 'PENDING') && <Chip size="small" color="warning" label="Handover requested" />}
        <Box sx={{ flexGrow: 1 }} />
        {isManager && t.status === 'NEW' && (
          <Button variant="outlined" onClick={() => run(() => api.post(`/tickets/${t.id}/auto-assign`))}>Auto-assign</Button>
        )}
        {isManager && ['NEW', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'CLOSED'].includes(t.status) && (
          <Button variant="contained" onClick={() => setDialog('assign')}>
            {t.status === 'NEW' ? 'Assign' : t.status === 'CLOSED' ? 'Reopen & assign' : t.status === 'ASSIGNED' ? 'Reassign' : 'Hand over to another engineer'}
          </Button>
        )}
        {isManager && user && ['NEW', 'ASSIGNED', 'CLOSED'].includes(t.status) && t.assignedTo?.id !== user.id && (
          <Button variant="outlined" onClick={() => run(() => api.post(`/tickets/${t.id}/assign`, { engineerId: user.id, remarks: `Taken by ${user.name}` }))}>
            Assign to myself
          </Button>
        )}
        <Button variant="outlined" onClick={() => navigate(`/tickets/${t.id}/receipt`)}>Acknowledgement receipt</Button>
        {canWork && t.status === 'ASSIGNED' && (
          <Button variant="contained" color="warning" onClick={() => run(() => api.patch(`/tickets/${t.id}/status`, { status: 'IN_PROGRESS', remarks: 'Work started' }))}>
            Start work
          </Button>
        )}
        {canWork && t.status === 'IN_PROGRESS' && (
          <>
            <Button variant="outlined" onClick={() => setDialog('hold')}>Put on hold</Button>
            <Button variant="contained" color="success" onClick={() => setDialog('close')}>Close call</Button>
          </>
        )}
        {canWork && t.status === 'ON_HOLD' && (
          <Button variant="contained" color="warning" onClick={() => run(() => api.patch(`/tickets/${t.id}/status`, { status: 'IN_PROGRESS', remarks: 'Work resumed' }))}>
            Resume work
          </Button>
        )}
        {isManager && ['NEW', 'ASSIGNED'].includes(t.status) && (
          <Button color="error" onClick={() => setDialog('cancel')}>Cancel request</Button>
        )}
      </Box>
      {actionError && <Alert severity="error" onClose={() => setActionError('')}>{actionError}</Alert>}

      {/* Summary */}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        <Card>
          <CardContent sx={{ display: 'grid', gap: 0.5 }}>
            <Typography variant="overline">Customer</Typography>
            <Typography fontWeight={600}>{t.customer.name}{t.customerBranch ? ` – ${t.customerBranch.name}` : ''}</Typography>
            {t.customerBranch && (t.customerBranch.address || t.customerBranch.contactMobile) && (
              <Typography variant="body2" color="text.secondary">
                Site: {[t.customerBranch.address, t.customerBranch.city].filter(Boolean).join(', ')}
                {t.customerBranch.contactName || t.customerBranch.contactMobile ? ` · Contact: ${[t.customerBranch.contactName, t.customerBranch.contactMobile].filter(Boolean).join(' ')}` : ''}
              </Typography>
            )}
            <Typography>{t.customer.mobile} {t.customer.email ? `· ${t.customer.email}` : ''}</Typography>
            {t.customer.referredBy && <Typography variant="body2" color="text.secondary">c/o {t.customer.referredBy}</Typography>}
            <Typography color="text.secondary">{[t.customer.address, t.customer.city].filter(Boolean).join(', ')}</Typography>
            {t.asset && (
              <Typography sx={{ mt: 1 }}>
                {t.asset.product.category}: {t.asset.product.brand} {t.asset.product.model}
                {t.asset.serialNo ? ` · S/N ${t.asset.serialNo}` : ''}
              </Typography>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent sx={{ display: 'grid', gap: 0.5 }}>
            <Typography variant="overline">Request</Typography>
            <Typography sx={{ whiteSpace: 'pre-wrap' }}>{t.problem}</Typography>
            {(t.itemDescription || t.serialNo) && (
              <Typography variant="body2"><b>Product / service:</b> {t.itemDescription ?? '—'}{t.serialNo ? ` · S/N ${t.serialNo}` : ''}</Typography>
            )}
            {t.section && <Typography variant="body2"><b>Section / department:</b> {t.section.name}</Typography>}
            {(t.sectionIncharge ?? t.section?.inchargeName) && <Typography variant="body2"><b>Section incharge:</b> {t.sectionIncharge ?? t.section?.inchargeName}</Typography>}
            {t.itemReceived && (
              <Alert severity="info" sx={{ mt: 0.5 }}>
                Item received from the customer on {fmtDateTime(t.receivedAt)}
                {t.accessories ? ` · with ${t.accessories}` : ''}{t.itemCondition ? ` · condition: ${t.itemCondition}` : ''}
              </Alert>
            )}
            <Typography variant="body2" color="text.secondary">
              Created {fmtDateTime(t.createdAt)}{t.createdBy ? ` by ${t.createdBy.name}` : ''} · Due {fmtDateTime(t.slaDueAt)}
            </Typography>
            <Typography variant="body2">Engineer: <b>{t.assignedTo?.name ?? 'Not assigned'}</b> {t.assignedTo?.mobile ?? ''}</Typography>
            {t.resolution && <Typography variant="body2">Resolution: {t.resolution}</Typography>}
            {!isCustomer && t.closeBillNo && (
              <Typography variant="body2">
                <b>Bill {t.closeBillNo}</b> · {fmtMoney(t.closeBillAmount)} · cost {fmtMoney(t.closeCost)} · collected {fmtMoney(t.totals.paid)}
              </Typography>
            )}
          </CardContent>
        </Card>
      </Box>

      {!isCustomer && (<>
      {/* Charges + totals */}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '2fr 1fr' } }}>
        <Card>
          <CardContent>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
              <Typography variant="h6" sx={{ flexGrow: 1 }}>Service charges</Typography>
              {editable && <Button onClick={() => setDialog('charge')}>Add charge</Button>}
            </Box>
            <Table size="small">
              <TableBody>
                {t.charges.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>{label(c.type)}{c.description ? ` · ${c.description}` : ''}</TableCell>
                    <TableCell align="right">{fmtMoney(c.amount)}</TableCell>
                    <TableCell align="right" width={48}>
                      {editable && (
                        <IconButton size="small" onClick={() => run(() => api.delete(`/tickets/${t.id}/charges/${c.id}`))}><DeleteIcon fontSize="small" /></IconButton>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {t.charges.length === 0 && <TableRow><TableCell>No charges</TableCell></TableRow>}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardContent sx={{ display: 'grid', gap: 0.5 }}>
            <Typography variant="h6">Amount</Typography>
            <Row k="Bill number" v={t.closeBillNo ?? '—'} />
            {t.closeBillAmount !== null && <Row k="Bill amount" v={fmtMoney(t.closeBillAmount)} />}
            {t.totals.total > 0 && <Row k="Charges" v={fmtMoney(t.totals.total)} />}
            <Row k="Collected" v={fmtMoney(t.totals.paid)} bold />
            {['CLOSED', 'INVOICED'].includes(t.status) && hasRole('SERVICE_HEAD', 'SALES', 'ENGINEER') && (
              <Button sx={{ mt: 1 }} variant="outlined" onClick={() => setDialog('payment')}>Record payment</Button>
            )}
          </CardContent>
        </Card>
      </Box>

      <HandoverPanel t={t} isManager={isManager} isAssignee={isAssignee} onChange={() => void reload()} />
      <ServiceCentrePanel t={t} canWork={canWork} onChange={() => void reload()} />
      </>)}

      {/* Payments + history */}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        {!isCustomer && <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>Payments</Typography>
            {t.payments.length === 0 && <Typography color="text.secondary">None yet</Typography>}
            {t.payments.map((p) => (
              <Typography key={p.id} variant="body2">
                {fmtDateTime(p.paidAt)} · {fmtMoney(p.amount)} · {modeLabel(p.mode)}{p.reference ? ` (${p.reference})` : ''} · by {p.collectedBy.name}
              </Typography>
            ))}
            {t.payments.length > 1 && (
              <Typography variant="body2" fontWeight={600} sx={{ mt: 0.5 }}>Total {fmtMoney(t.totals.paid)}: {paidByMode(t.payments, fmtMoney)}</Typography>
            )}
          </CardContent>
        </Card>}
        {!isCustomer && <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>History</Typography>
            {t.statusHistory.map((h) => (
              <Box key={h.id} sx={{ mb: 1 }}>
                <Typography variant="body2"><b>{label(h.toStatus)}</b> · {h.changedBy ? `${h.changedBy.name} · ` : ''}{fmtDateTime(h.createdAt)}</Typography>
                {!isCustomer && h.remarks && <Typography variant="body2" color="text.secondary">{h.remarks}</Typography>}
              </Box>
            ))}
          </CardContent>
        </Card>}
      </Box>

      <Attachments ticketId={t.id} />

      {['CLOSED', 'INVOICED'].includes(t.status) && (t.feedback || user?.role === 'CUSTOMER') && (
        <FeedbackCard ticket={t} canGive={user?.role === 'CUSTOMER'} onSaved={() => void reload()} />
      )}

      {/* ---------- dialogs ---------- */}
      <Dialog open={dialog === 'assign'} onClose={() => setDialog('')} fullWidth maxWidth="xs">
        <DialogTitle>Assign engineer</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          <TextField select label="Engineer" value={engineerId} onChange={(e) => setEngineerId(e.target.value)}>
            {engineers.map((e) => (
              <MenuItem key={e.id} value={e.id}>{e.name} · {e.openTickets} open {e.skills.length ? `· ${e.skills.join(', ')}` : ''}</MenuItem>
            ))}
          </TextField>
          <TextField label="Note (optional)" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog('')}>Cancel</Button>
          <Button variant="contained" disabled={!engineerId} onClick={() => run(() => api.post(`/tickets/${t.id}/assign`, { engineerId, remarks: remarks || undefined }))}>Assign</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === 'hold' || dialog === 'cancel'} onClose={() => setDialog('')} fullWidth maxWidth="xs">
        <DialogTitle>{dialog === 'hold' ? 'Put on hold' : 'Cancel request'}</DialogTitle>
        <DialogContent sx={{ pt: '8px !important' }}>
          <TextField fullWidth label={dialog === 'hold' ? 'Reason (e.g. waiting for a part)' : 'Reason for cancelling'} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog('')}>Back</Button>
          <Button variant="contained" color={dialog === 'cancel' ? 'error' : 'primary'} disabled={!remarks.trim()}
            onClick={() => run(() => api.patch(`/tickets/${t.id}/status`, { status: dialog === 'hold' ? 'ON_HOLD' : 'CANCELLED', remarks }))}>
            Confirm
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === 'charge'} onClose={() => setDialog('')} fullWidth maxWidth="xs">
        <DialogTitle>Add service charge</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          <TextField select label="Type" value={chargeType} onChange={(e) => setChargeType(e.target.value as ChargeType)}>
            {(['LABOUR', 'VISIT', 'OTHER'] as ChargeType[]).map((c) => <MenuItem key={c} value={c}>{label(c)}</MenuItem>)}
          </TextField>
          <TextField label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
          <TextField type="number" label="Amount (₹)" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog('')}>Cancel</Button>
          <Button variant="contained" disabled={!amount} onClick={() => run(() => api.post(`/tickets/${t.id}/charges`, { type: chargeType, description: description || undefined, amount: Number(amount) }))}>Add</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === 'close'} onClose={() => setDialog('')} fullWidth maxWidth="sm">
        <DialogTitle>Close call</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          <TextField label="Work done / resolution" value={resolution} onChange={(e) => setResolution(e.target.value)} multiline minRows={3} required />
          <Typography variant="subtitle2">Bill details (all three are required)</Typography>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' } }}>
            <TextField label="Bill number" value={billNo} onChange={(e) => setBillNo(e.target.value)} required error={billNo.trim() === ''}
              helperText="From the billing application" slotProps={{ htmlInput: { maxLength: 40 } }} />
            <TextField type="number" label="Bill amount (₹)" value={billAmount} onChange={(e) => setBillAmount(e.target.value)} required error={billAmount === '' || Number(billAmount) < 0}
              slotProps={{ htmlInput: { min: 0, step: '0.01' } }} />
            <TextField type="number" label="Cost (₹)" value={cost} onChange={(e) => setCost(e.target.value)} required error={cost === '' || Number(cost) < 0}
              helperText="Our cost of the service" slotProps={{ htmlInput: { min: 0, step: '0.01' } }} />
          </Box>
          <Typography variant="subtitle2">Amount collected (required)</Typography>
          <Typography variant="body2" color="text.secondary">
            Enter what the customer paid against this bill, or 0 if nothing was collected. If it was paid in more than one way, add a row for each.
            {user?.role === 'ENGINEER' ? ' It also goes to the Service head under Collected amount for approval.' : ''}
          </Typography>
          <PaymentSplit rows={payRows} onChange={setPayRows} due={billAmount === '' ? undefined : Math.max(0, Number(billAmount) - t.totals.paid)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog('')}>Back</Button>
          <Button variant="contained" color="success"
            disabled={resolution.trim().length < 5 || billNo.trim() === '' || billAmount === '' || Number(billAmount) < 0 || cost === '' || Number(cost) < 0 || !amountEntered}
            onClick={() => run(() => api.post(`/tickets/${t.id}/close`, {
              resolution,
              billNo: billNo.trim(),
              billAmount: Number(billAmount),
              cost: Number(cost),
              amountCollected: Math.round(payRowsTotal(payRows) * 100) / 100,
              payments: payRowsTotal(payRows) > 0 ? payRowsToPayments(payRows) : undefined,
            }))}>
            Close call
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={dialog === 'payment'} onClose={() => setDialog('')} fullWidth maxWidth="sm">
        <DialogTitle>Record payment{t.closeBillNo ? ` · bill ${t.closeBillNo}` : ''}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          <Typography variant="body2" color="text.secondary">If the customer pays in more than one way, such as part cash and part GPay, add a row for each.</Typography>
          <PaymentSplit rows={payRows} onChange={setPayRows} due={stillDue(t)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialog('')}>Cancel</Button>
          <Button variant="contained" disabled={!amountEntered || payRowsTotal(payRows) <= 0} onClick={() => run(() => api.post(`/tickets/${t.id}/payments`, { payments: payRowsToPayments(payRows) }))}>
            Save {payRowsTotal(payRows) > 0 ? fmtMoney(payRowsTotal(payRows)) : ''}
          </Button>
        </DialogActions>
      </Dialog>

      <Button onClick={() => void reload()} sx={{ justifySelf: 'start' }}>Refresh</Button>
    </Box>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
      <Typography fontWeight={bold ? 600 : 400}>{k}</Typography>
      <Typography fontWeight={bold ? 600 : 400}>{v}</Typography>
    </Box>
  );
}

function Attachments({ ticketId }: { ticketId: string }) {
  const { data } = useFetch<{ id: string; kind: string; fileName: string; mimeType: string; createdAt: string; uploadedBy: { name: string } }[]>(
    `/tickets/${ticketId}/attachments`,
  );
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    // files need the auth header, so fetch them as blobs
    data?.filter((a) => a.mimeType.startsWith('image/')).forEach(async (a) => {
      const r = await api.get(`/files/${a.id}`, { responseType: 'blob' });
      setUrls((u) => ({ ...u, [a.id]: URL.createObjectURL(r.data as Blob) }));
    });
  }, [data]);

  if (!data?.length) return null;
  return (
    <Card>
      <CardContent>
        <Typography variant="h6" gutterBottom>Photos & signature</Typography>
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          {data.map((a) => (
            <Box key={a.id} sx={{ width: 160 }}>
              {urls[a.id]
                ? <img src={urls[a.id]} alt={a.fileName} style={{ width: 160, height: 120, objectFit: 'cover', borderRadius: 8, border: '1px solid #ddd', background: '#fff' }} />
                : <Box sx={{ width: 160, height: 120, bgcolor: 'grey.200', borderRadius: 2 }} />}
              <Typography variant="caption" display="block">{a.kind.toLowerCase()} · {a.uploadedBy.name}</Typography>
            </Box>
          ))}
        </Box>
      </CardContent>
    </Card>
  );
}

function FeedbackCard({ ticket, canGive, onSaved }: { ticket: TicketDetail; canGive: boolean; onSaved: () => void }) {
  const [rating, setRating] = useState<number | null>(5);
  const [comment, setComment] = useState('');
  const [err, setErr] = useState('');

  if (ticket.feedback) {
    return (
      <Card>
        <CardContent>
          <Typography variant="h6">Customer rating</Typography>
          <Rating value={ticket.feedback.rating} readOnly />
          {ticket.feedback.comment && <Typography>{ticket.feedback.comment}</Typography>}
        </CardContent>
      </Card>
    );
  }
  if (!canGive) return null;
  return (
    <Card>
      <CardContent sx={{ display: 'grid', gap: 1 }}>
        <Typography variant="h6">How was our service?</Typography>
        {err && <Alert severity="error">{err}</Alert>}
        <Rating value={rating} onChange={(_, v) => setRating(v)} size="large" />
        <TextField label="Comments (optional)" value={comment} onChange={(e) => setComment(e.target.value)} multiline minRows={2} />
        <Button variant="contained" sx={{ justifySelf: 'start' }} disabled={!rating}
          onClick={async () => {
            try { await api.post(`/tickets/${ticket.id}/feedback`, { rating, comment: comment || undefined }); onSaved(); }
            catch (e) { setErr(errorMessage(e)); }
          }}>
          Submit
        </Button>
      </CardContent>
    </Card>
  );
}
