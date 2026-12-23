import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, TextField, Typography,
} from '@mui/material';
import { api, errorMessage } from '../api/client';
import type { Customer, CustomerBranch, CustomerSection, Paged, Priority, ServiceType } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { label } from '../utils/format';
import { SERVICE_TYPE_OPTIONS } from '../utils/requests';

export default function NewTicketPage() {
  const { user, hasRole } = useAuth();
  const navigate = useNavigate();
  const isCustomer = user?.role === 'CUSTOMER';
  const canAddSections = hasRole('SERVICE_HEAD') || isCustomer; // the Service head (and admin) or the customer themselves can add a section on the spot

  const [customerQuery, setCustomerQuery] = useState('');
  const [customerOptions, setCustomerOptions] = useState<Customer[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [branches, setBranches] = useState<CustomerBranch[]>([]);
  const [sections, setSections] = useState<CustomerSection[]>([]);
  const [branchId, setBranchId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [sectionIncharge, setSectionIncharge] = useState('');
  const [kind, setKind] = useState<'' | 'PRODUCT' | 'SERVICE'>(''); // optional: a product has no serial number to give, a service can
  const [item, setItem] = useState(''); // product or service name
  const [serialNo, setSerialNo] = useState('');
  const [problem, setProblem] = useState('');
  const [priority, setPriority] = useState<Priority>('MEDIUM');
  const [serviceType, setServiceType] = useState<ServiceType | ''>('');
  const [received, setReceived] = useState(false);
  const [accessories, setAccessories] = useState('');
  const [condition, setCondition] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newSection, setNewSection] = useState('');
  const [newIncharge, setNewIncharge] = useState('');
  const [addError, setAddError] = useState('');

  useEffect(() => {
    if (isCustomer) {
      api.get<CustomerBranch[]>('/me/branches').then((r) => setBranches(r.data.filter((b) => b.isActive))).catch(() => setBranches([]));
      api.get<CustomerSection[]>('/me/sections').then((r) => setSections(r.data)).catch(() => setSections([]));
      return;
    }
    const h = setTimeout(() => {
      api.get<Paged<Customer>>('/customers', { params: { search: customerQuery, limit: 20 } })
        .then((r) => setCustomerOptions(r.data.items))
        .catch(() => undefined);
    }, 300);
    return () => clearTimeout(h);
  }, [customerQuery, isCustomer]);

  useEffect(() => {
    if (isCustomer) return;
    setBranchId('');
    setSectionId('');
    if (!customer) {
      setBranches([]);
      setSections([]);
      return;
    }
    api.get<{ branches: CustomerBranch[]; sections: CustomerSection[] }>(`/customers/${customer.id}`).then((r) => {
      setBranches(r.data.branches.filter((b) => b.isActive));
      setSections((r.data.sections ?? []).filter((s) => s.isActive));
    });
  }, [customer, isCustomer]);

  const addSection = async () => {
    setAddError('');
    try {
      const { data } = await api.post<CustomerSection>(isCustomer ? '/me/sections' : `/customers/${customer!.id}/sections`, { name: newSection.trim(), inchargeName: newIncharge.trim() || undefined });
      setSections((s) => [...s, data].sort((a, b) => a.name.localeCompare(b.name)));
      setSectionId(data.id);
      setSectionIncharge(data.inchargeName ?? ''); // the new section's incharge goes straight onto this request
      setAddOpen(false);
      setNewSection('');
      setNewIncharge('');
    } catch (e) { setAddError(errorMessage(e)); }
  };

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/tickets', {
        customerId: isCustomer ? undefined : customer?.id,
        customerBranchId: branchId || undefined,
        sectionId: sectionId || undefined,
        sectionIncharge: sectionIncharge.trim() || undefined,
        itemDescription: item.trim() || undefined,
        serialNo: kind === 'PRODUCT' ? undefined : serialNo.trim().toUpperCase() || undefined,
        itemReceived: !isCustomer && received ? true : undefined,
        accessories: !isCustomer && received && accessories.trim() ? accessories.trim() : undefined,
        itemCondition: !isCustomer && received && condition.trim() ? condition.trim() : undefined,
        problem,
        priority,
        serviceType: serviceType || undefined,
      });
      // an item taken in is acknowledged with a receipt the customer is handed straight away
      navigate(received && !isCustomer ? `/tickets/${data.id}/receipt` : `/tickets/${data.id}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box sx={{ maxWidth: 760, display: 'grid', gap: 2 }}>
      <Typography variant="h5" fontWeight={600}>New service request</Typography>
      {error && <Alert severity="error">{error}</Alert>}
      <Card>
        <CardContent sx={{ display: 'grid', gap: 2 }}>
          {!isCustomer && (
            <Autocomplete
              options={customerOptions}
              value={customer}
              onChange={(_, v) => setCustomer(v)}
              onInputChange={(_, v) => setCustomerQuery(v)}
              getOptionLabel={(c) => `${c.name} · ${c.mobile}`}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              filterOptions={(x) => x}
              renderInput={(p) => <TextField {...p} label="Customer (search name or mobile)" required />}
            />
          )}
          {branches.length > 0 && (
            <TextField select required label="Branch / location" value={branchId} onChange={(e) => setBranchId(e.target.value)}
              helperText="Which branch is this request for?">
              {branches.map((b) => <MenuItem key={b.id} value={b.id}>{b.name}{b.city ? ` · ${b.city}` : ''}</MenuItem>)}
            </TextField>
          )}
          {(sections.length > 0 || (canAddSections && (customer || isCustomer))) && (
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
              <TextField select fullWidth label="Section / department" value={sectionId} onChange={(e) => { setSectionId(e.target.value); setSectionIncharge(sections.find((x) => x.id === e.target.value)?.inchargeName ?? ''); }}
                helperText={sections.length === 0 ? 'None yet for this customer. Add one with the button.' : 'e.g. Electronics section, Accounts section'}>
                <MenuItem value="">Not specified</MenuItem>
                {sections.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}{s.inchargeName ? ` · Incharge: ${s.inchargeName}` : ''}</MenuItem>)}
              </TextField>
              {canAddSections && (customer || isCustomer) && <Button sx={{ mt: 0.5, whiteSpace: 'nowrap' }} onClick={() => { setAddError(''); setAddOpen(true); }}>Add section</Button>}
            </Box>
          )}
          <TextField label="Section / department incharge name" value={sectionIncharge} onChange={(e) => setSectionIncharge(e.target.value)} helperText="Optional. Filled in from the section when it has one, and you can change it." error={sectionIncharge.trim().length === 1} />
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: kind === 'PRODUCT' ? '1fr 2fr' : '1fr 2fr 1.2fr' } }}>
            <TextField select label="Product / service (optional)" value={kind} onChange={(e) => { const k = e.target.value as typeof kind; setKind(k); if (k === 'PRODUCT') setSerialNo(''); }}>
              <MenuItem value="">Not specified</MenuItem>
              <MenuItem value="PRODUCT">Product</MenuItem>
              <MenuItem value="SERVICE">Service</MenuItem>
            </TextField>
            <TextField label={kind === 'SERVICE' ? 'Service' : kind === 'PRODUCT' ? 'Product' : 'Product or service'} placeholder="e.g. HP LaserJet 1020, or CCTV installation" value={item} onChange={(e) => setItem(e.target.value)} />
            {kind !== 'PRODUCT' && (
              <TextField label="Serial no. (S/N)" value={serialNo} onChange={(e) => setSerialNo(e.target.value.toUpperCase())}
                slotProps={{ htmlInput: { style: { textTransform: 'uppercase' } } }} />
            )}
          </Box>
          <TextField label={kind === 'PRODUCT' ? 'Describe the requirements' : 'Describe the problem'} value={problem} onChange={(e) => setProblem(e.target.value)} multiline minRows={3} required />
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <TextField select label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {(['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as Priority[]).map((p) => <MenuItem key={p} value={p}>{label(p)}</MenuItem>)}
            </TextField>
            {!isCustomer && (
              <TextField select label="Service type" value={serviceType} onChange={(e) => setServiceType(e.target.value as ServiceType)}>
                <MenuItem value="">Auto (from warranty / AMC)</MenuItem>
                {SERVICE_TYPE_OPTIONS.map((s) => <MenuItem key={s.value} value={s.value}>{s.label}</MenuItem>)}
              </TextField>
            )}
          </Box>

          {!isCustomer && (
            <Box sx={{ border: '1px dashed', borderColor: received ? 'primary.main' : 'divider', borderRadius: 2, p: 1.5, display: 'grid', gap: 1.5 }}>
              <FormControlLabel control={<Checkbox checked={received} onChange={(e) => setReceived(e.target.checked)} />} label={<b>We are taking an item from the customer</b>} />
              {received && (
                <>
                  <Typography variant="body2" color="text.secondary">An acknowledgement receipt is printed for the customer once you create the request.</Typography>
                  <TextField label="What came with it (accessories)" placeholder="e.g. Power cable, toner cartridge, carry bag" value={accessories} onChange={(e) => setAccessories(e.target.value)} />
                  <TextField label="Condition when received" placeholder="e.g. Scratch on the cover, no power" value={condition} onChange={(e) => setCondition(e.target.value)} />
                </>
              )}
            </Box>
          )}

          <Button variant="contained" size="large" onClick={submit} disabled={busy || sectionIncharge.trim().length === 1 || problem.trim().length < 5 || (!isCustomer && !customer) || (branches.length > 0 && !branchId)}>
            {busy ? 'Saving…' : received && !isCustomer ? 'Create request and open the receipt' : 'Create request'}
          </Button>
          {!isCustomer && user?.role === 'ENGINEER' && (
            <Typography variant="caption" color="text.secondary">You can log a request here, but only the Service head assigns it to an engineer.</Typography>
          )}
        </CardContent>
      </Card>

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Add a section for {customer?.name}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {addError && <Alert severity="error">{addError}</Alert>}
          <TextField label="Section / department name" value={newSection} onChange={(e) => setNewSection(e.target.value)} autoFocus placeholder="e.g. Electronics Section" />
          <TextField label="Section / department incharge name" value={newIncharge} onChange={(e) => setNewIncharge(e.target.value)} helperText="Optional" error={newIncharge.trim().length === 1} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddOpen(false)}>Cancel</Button>
          <Button variant="contained" disabled={newSection.trim().length < 2 || newIncharge.trim().length === 1} onClick={addSection}>Add</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
