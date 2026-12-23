import { useState } from 'react';
import { useNavigate, useParams, Link as RouterLink } from 'react-router';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { useAuth } from '../auth/AuthContext';
import type { Asset, BillingStatus, Customer, CustomerBranch, Product, TicketStatus } from '../api/types';
import { fmtDate, fmtDateTime, fmtMoney } from '../utils/format';
import { StatusChip } from '../components/StatusChip';
import { BranchesCard } from '../components/BranchesCard';
import { SectionsCard } from '../components/SectionsCard';
import { CustomerFormDialog } from '../components/CustomerFormDialog';
import { termsLabel } from './CustomersPage';

type Detail = Customer & {
  assets: Asset[];
  branches: CustomerBranch[];
  billing: BillingStatus;
  canDelete: boolean;
  tickets: { id: string; ticketNo: string; status: TicketStatus; problem: string; createdAt: string; customerBranch: { id: string; name: string } | null }[];
};

const blankAsset = { productId: '', customerBranchId: '', serialNo: '', purchaseDate: '', warrantyEnd: '', amcEnd: '' };

export default function CustomerDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, hasRole } = useAuth();
  const isAdmin = user?.role === 'SUPER_ADMIN';
  const { data: c, error, reload } = useFetch<Detail>(`/customers/${id}`);
  const { data: products } = useFetch<Product[]>('/products');
  const [open, setOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState(blankAsset);
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');

  const save = async () => {
    try {
      const body = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ''));
      await api.post(`/customers/${id}/assets`, body);
      setOpen(false);
      setForm(blankAsset);
      await reload();
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  const remove = async () => {
    if (!c || !confirm(`Delete ${c.name}? This also removes their branches, assets and portal login.`)) return;
    try {
      await api.delete(`/customers/${c.id}`);
      navigate('/customers', { replace: true });
    } catch (e) {
      setActionError(errorMessage(e));
    }
  };

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!c) return <Typography>Loading…</Typography>;

  return (
    <Box sx={{ display: 'grid', gap: 2, maxWidth: 1000 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        <Typography variant="h5" fontWeight={600} sx={{ flexGrow: 1 }}>{c.name}</Typography>
        {isAdmin && (
          <>
            <Button variant="outlined" onClick={() => setEditOpen(true)}>Edit</Button>
            <Tooltip title={c.canDelete ? '' : 'This customer has requests, job cards or AMC contracts, so it cannot be deleted'}>
              <span><Button color="error" disabled={!c.canDelete} onClick={remove}>Delete</Button></span>
            </Tooltip>
          </>
        )}
      </Box>
      <Typography color="text.secondary">
        {c.mobile} {c.email ? `· ${c.email}` : ''} {c.city ? `· ${c.city}` : ''} {c.referredBy ? `· c/o ${c.referredBy}` : ''}
      </Typography>
      {actionError && <Alert severity="error" onClose={() => setActionError('')}>{actionError}</Alert>}

      <Card>
        <CardContent sx={{ display: 'grid', gap: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <Typography variant="h6">Payment terms</Typography>
            <Chip label={termsLabel(c)} />
            {c.billing.blocked && <Chip color="error" label="Billing blocked" />}
          </Box>
          <Typography variant="body2" color="text.secondary">
            Outstanding: {fmtMoney(c.billing.outstanding)}
            {c.billing.overdueAmount > 0 && ` · Overdue: ${fmtMoney(c.billing.overdueAmount)}`}
          </Typography>
          {c.billing.blocked && (
            <Alert severity="error">
              New invoices cannot be raised for this customer until the overdue amount is paid:{' '}
              {c.billing.overdue.map((i, n) => (
                <span key={i.id}>{n > 0 && ', '}<RouterLink to={`/invoices/${i.id}`}>{i.invoiceNo}</RouterLink> ({fmtMoney(i.balance)}, due {fmtDate(i.dueDate)})</span>
              ))}
            </Alert>
          )}
        </CardContent>
      </Card>

      <BranchesCard customerId={c.id} isAdmin={isAdmin} onChange={reload} />
      <SectionsCard customerId={c.id} canEdit={hasRole('SERVICE_HEAD')} />

      <Card>
        <CardContent>
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
            <Typography variant="h6" sx={{ flexGrow: 1 }}>Products / assets</Typography>
            <Button onClick={() => setOpen(true)}>Add asset</Button>
          </Box>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow><TableCell>Product</TableCell><TableCell>Branch</TableCell><TableCell>Serial no.</TableCell><TableCell>Purchased</TableCell><TableCell>Warranty till</TableCell><TableCell>AMC till</TableCell></TableRow>
              </TableHead>
              <TableBody>
                {c.assets.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>{a.product.category} · {a.product.brand} {a.product.model}</TableCell>
                    <TableCell>{a.customerBranch?.name ?? '—'}</TableCell>
                    <TableCell>{a.serialNo ?? '—'}</TableCell>
                    <TableCell>{fmtDate(a.purchaseDate)}</TableCell>
                    <TableCell>{fmtDate(a.warrantyEnd)}</TableCell>
                    <TableCell>{fmtDate(a.amcEnd)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>Recent requests</Typography>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableBody>
                {c.tickets.map((t) => (
                  <TableRow key={t.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/tickets/${t.id}`)}>
                    <TableCell>{t.ticketNo}</TableCell>
                    <TableCell>{t.customerBranch?.name ?? '—'}</TableCell>
                    <TableCell>{t.problem}</TableCell>
                    <TableCell><StatusChip status={t.status} /></TableCell>
                    <TableCell>{fmtDateTime(t.createdAt)}</TableCell>
                  </TableRow>
                ))}
                {c.tickets.length === 0 && <TableRow><TableCell>No requests yet</TableCell></TableRow>}
              </TableBody>
            </Table>
          </Box>
        </CardContent>
      </Card>

      <CustomerFormDialog open={editOpen} customer={c} canSetTerms={isAdmin} onClose={() => setEditOpen(false)} onSaved={reload} />

      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Add asset</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {formError && <Alert severity="error">{formError}</Alert>}
          <TextField select label="Product" value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })}>
            {products?.map((p) => <MenuItem key={p.id} value={p.id}>{p.category} · {p.brand} {p.model}</MenuItem>)}
          </TextField>
          {c.branches.length > 0 && (
            <TextField select label="Branch (where it is kept)" value={form.customerBranchId} onChange={(e) => setForm({ ...form, customerBranchId: e.target.value })}>
              <MenuItem value="">Not specified</MenuItem>
              {c.branches.filter((b) => b.isActive).map((b) => <MenuItem key={b.id} value={b.id}>{b.name}</MenuItem>)}
            </TextField>
          )}
          <TextField label="Serial number" value={form.serialNo} onChange={(e) => setForm({ ...form, serialNo: e.target.value })} />
          {(['purchaseDate', 'warrantyEnd', 'amcEnd'] as const).map((k) => (
            <TextField key={k} type="date" label={{ purchaseDate: 'Purchase date', warrantyEnd: 'Warranty ends', amcEnd: 'AMC ends' }[k]}
              value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          ))}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="contained" disabled={!form.productId} onClick={save}>Save</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
