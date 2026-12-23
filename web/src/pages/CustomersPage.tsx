import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Alert, Box, Button, Card, Chip, IconButton, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import EditIcon from '@mui/icons-material/EditOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { useAuth } from '../auth/AuthContext';
import { Pager } from '../components/Pager';
import { CustomerFormDialog } from '../components/CustomerFormDialog';
import type { Customer, Paged } from '../api/types';

export const termsLabel = (c: Pick<Customer, 'paymentTerms' | 'creditDays'>) => (c.paymentTerms === 'CREDIT' ? `Credit · ${c.creditDays} days` : 'Cash on delivery');

export default function CustomersPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === 'SUPER_ADMIN';
  const [search, setSearch] = useState('');
  const pager = usePager();
  const { data, error, reload } = useFetch<Paged<Customer>>(`/customers?${pager.query}&search=${encodeURIComponent(search)}`);
  const [editing, setEditing] = useState<Customer | null | undefined>(undefined); // undefined = closed, null = new
  const [actionError, setActionError] = useState('');

  const remove = async (c: Customer) => {
    if (!confirm(`Delete ${c.name}? This also removes their branches, assets and portal login.`)) return;
    setActionError('');
    try {
      await api.delete(`/customers/${c.id}`);
      await reload();
    } catch (e) {
      setActionError(errorMessage(e));
    }
  };

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <Typography variant="h5" fontWeight={600} sx={{ flexGrow: 1 }}>Customers</Typography>
        <Button variant="contained" onClick={() => setEditing(null)}>Add customer</Button>
      </Box>
      <TextField size="small" label="Search name / mobile / branch / c/o" value={search} onChange={(e) => { setSearch(e.target.value); pager.reset(); }} sx={{ maxWidth: 360 }} />
      {(error || actionError) && <Alert severity="error" onClose={() => setActionError('')}>{error || actionError}</Alert>}
      <Card sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell><TableCell>Mobile</TableCell><TableCell>City</TableCell><TableCell>C/O (referred by)</TableCell><TableCell>Payment terms</TableCell>
              <TableCell align="right">Branches</TableCell><TableCell align="right">Assets</TableCell><TableCell align="right">Requests</TableCell>
              {isAdmin && <TableCell align="right">Actions</TableCell>}
            </TableRow>
          </TableHead>
          <TableBody>
            {data?.items.map((c) => (
              <TableRow key={c.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/customers/${c.id}`)}>
                <TableCell>
                  {c.name}
                  {c.billingBlocked && <Chip size="small" color="error" label="Billing blocked" sx={{ ml: 1 }} />}
                </TableCell>
                <TableCell>{c.mobile}</TableCell>
                <TableCell>{c.city ?? '—'}</TableCell>
                <TableCell>{c.referredBy ?? '—'}</TableCell>
                <TableCell>{termsLabel(c)}</TableCell>
                <TableCell align="right">{c._count?.branches ?? 0}</TableCell>
                <TableCell align="right">{c._count?.assets ?? 0}</TableCell>
                <TableCell align="right">{c._count?.tickets ?? 0}</TableCell>
                {isAdmin && (
                  <TableCell align="right" onClick={(e) => e.stopPropagation()} sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="Edit"><IconButton size="small" onClick={() => setEditing(c)}><EditIcon fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title={c.canDelete ? 'Delete' : 'Has requests, job cards or AMC contracts, so it cannot be deleted'}>
                      <span>
                        <IconButton size="small" color="error" disabled={!c.canDelete} onClick={() => remove(c)}><DeleteIcon fontSize="small" /></IconButton>
                      </span>
                    </Tooltip>
                  </TableCell>
                )}
              </TableRow>
            ))}
            {data?.items.length === 0 && <TableRow><TableCell colSpan={isAdmin ? 9 : 8} align="center">No customers found</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Pager pager={pager} total={data?.total ?? 0} />
      </Card>

      <CustomerFormDialog open={editing !== undefined} customer={editing} canSetTerms={isAdmin} onClose={() => setEditing(undefined)} onSaved={reload} />
    </Box>
  );
}
