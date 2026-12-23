import { digits10, mobileInvalid, MOBILE_HINT } from '../utils/phone';
import { useEffect, useState } from 'react';
import {
  Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, TextField, Typography,
} from '@mui/material';
import { api, errorMessage } from '../api/client';
import type { Customer, PaymentTerms } from '../api/types';

const blank = { name: '', mobile: '', email: '', referredBy: '', gstin: '', address: '', city: '', stateCode: '', isCompany: false, paymentTerms: 'COD' as PaymentTerms, creditDays: '' };

const fromCustomer = (c: Customer) => ({
  name: c.name,
  mobile: c.mobile,
  email: c.email ?? '',
  referredBy: c.referredBy ?? '',
  gstin: c.gstin ?? '',
  address: c.address ?? '',
  city: c.city ?? '',
  stateCode: c.stateCode ?? '',
  isCompany: c.isCompany,
  paymentTerms: c.paymentTerms,
  creditDays: c.creditDays ? String(c.creditDays) : '',
});

/** Add a customer, or edit one when `customer` is given. Payment terms are only editable by an admin. */
export function CustomerFormDialog({ open, customer, canSetTerms, onClose, onSaved }: {
  open: boolean;
  customer?: Customer | null;
  canSetTerms: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState(blank);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(customer ? fromCustomer(customer) : blank);
      setError('');
    }
  }, [open, customer]);

  const set = (k: keyof typeof blank, v: string | boolean) => setForm({ ...form, [k]: v });
  const text = (k: 'name' | 'mobile' | 'email' | 'referredBy' | 'address' | 'city' | 'stateCode' | 'gstin', lbl: string, extra?: object) => (
    <TextField label={lbl} value={form[k]} onChange={(e) => set(k, k === 'gstin' ? e.target.value.toUpperCase() : e.target.value)} {...extra} />
  );

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const optional = (v: string) => (v.trim() === '' ? (customer ? null : undefined) : v.trim()); // null clears a field when editing
      const body: Record<string, unknown> = {
        name: form.name.trim(),
        mobile: form.mobile,
        email: optional(form.email),
        referredBy: optional(form.referredBy),
        address: optional(form.address),
        city: optional(form.city),
        isCompany: form.isCompany,
      };
      if (canSetTerms) {
        body.paymentTerms = form.paymentTerms;
        body.creditDays = form.paymentTerms === 'CREDIT' ? Number(form.creditDays) : 0;
      }
      if (customer) await api.patch(`/customers/${customer.id}`, body);
      else await api.post('/customers', body);
      onSaved();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{customer ? `Edit ${customer.name}` : 'Add customer'}</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
        {error && <Alert severity="error">{error}</Alert>}
        {text('name', 'Name')}
        {text('mobile', 'Mobile', { inputProps: { maxLength: 10, inputMode: 'numeric' }, onChange: (e: { target: { value: string } }) => set('mobile', digits10(e.target.value)), error: mobileInvalid(form.mobile), helperText: MOBILE_HINT })}
        {text('email', 'Email')}
        {text('referredBy', 'C/O (referred by)', { helperText: 'Whose reference this customer came through' })}
        <FormControlLabel control={<Checkbox checked={form.isCompany} onChange={(e) => set('isCompany', e.target.checked)} />} label="Company / business" />
        {text('address', 'Address')}
        {text('city', 'City')}

        <Typography variant="subtitle2" sx={{ mt: 1 }}>Payment terms</Typography>
        <TextField select label="Terms" value={form.paymentTerms} onChange={(e) => set('paymentTerms', e.target.value)} disabled={!canSetTerms}
          helperText={canSetTerms ? undefined : 'Only an admin can change payment terms'}>
          <MenuItem value="COD">Cash on delivery</MenuItem>
          <MenuItem value="CREDIT">Credit period</MenuItem>
        </TextField>
        {form.paymentTerms === 'CREDIT' && (
          <TextField type="number" label="Credit period (days)" value={form.creditDays} onChange={(e) => set('creditDays', e.target.value)} disabled={!canSetTerms}
            helperText="Billing is blocked once an invoice is unpaid past this many days" inputProps={{ min: 1, max: 365 }} />
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={busy || form.name.trim().length < 2 || mobileInvalid(form.mobile, true) || (form.paymentTerms === 'CREDIT' && !(Number(form.creditDays) >= 1))}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
