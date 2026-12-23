import { digits10, mobileInvalid, MOBILE_HINT } from '../utils/phone';
import { useState } from 'react';
import {
  Alert, Box, Button, Card, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Switch,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import EditIcon from '@mui/icons-material/EditOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { useAuth } from '../auth/AuthContext';
import { Pager } from '../components/Pager';
import type { Paged, Role, UserRow } from '../api/types';
import { label } from '../utils/format';

const ROLES: Role[] = ['SUPER_ADMIN', 'SERVICE_HEAD', 'ENGINEER', 'SALES'];
const blank = { name: '', mobile: '', email: '', password: '', role: 'ENGINEER' as Role, skills: '', taDaGrade: '' };

export default function UsersPage() {
  const { user: me } = useAuth();
  const pager = usePager();
  const [search, setSearch] = useState('');
  const { data: grades } = useFetch<{ id: string; grade: string }[]>('/tada/policies'); // the grades set up on the TA/DA policy page
  const { data, reload, error } = useFetch<Paged<UserRow>>(`/users?${pager.query}&search=${encodeURIComponent(search)}`);
  const [editing, setEditing] = useState<UserRow | null | undefined>(undefined); // undefined = closed, null = new
  const [form, setForm] = useState(blank);
  const [err, setErr] = useState('');
  const [actionError, setActionError] = useState('');

  const openDialog = (u: UserRow | null) => {
    setErr('');
    setForm(u ? { name: u.name, mobile: u.mobile, email: u.email ?? '', password: '', role: u.role, skills: u.skills.join(', '), taDaGrade: u.taDaGrade ?? '' } : blank);
    setEditing(u);
  };

  const save = async () => {
    const skills = form.skills.split(',').map((s) => s.trim()).filter(Boolean);
    try {
      if (editing) {
        await api.patch(`/users/${editing.id}`, {
          name: form.name.trim(), mobile: form.mobile, email: form.email.trim() || null, role: form.role,
          skills: form.role === 'ENGINEER' ? skills : [], taDaGrade: form.taDaGrade.trim() || null,
        });
      } else {
        await api.post('/users', {
          name: form.name.trim(), mobile: form.mobile, email: form.email.trim() || undefined, password: form.password, role: form.role,
          skills: skills.length ? skills : undefined, taDaGrade: form.taDaGrade.trim() || undefined,
        });
      }
      setEditing(undefined);
      await reload();
    } catch (e) { setErr(errorMessage(e)); }
  };

  const toggle = async (u: UserRow) => {
    setActionError('');
    try { await api.patch(`/users/${u.id}`, { isActive: !u.isActive }); await reload(); } catch (e) { setActionError(errorMessage(e)); }
  };

  const remove = async (u: UserRow) => {
    if (!confirm(`Delete ${u.name}? This cannot be undone.`)) return;
    setActionError('');
    try { await api.delete(`/users/${u.id}`); await reload(); } catch (e) { setActionError(errorMessage(e)); }
  };

  const valid = form.name.trim().length >= 2 && !mobileInvalid(form.mobile, true) && (editing || form.password.length >= 8);

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center' }}>
        <Typography variant="h5" fontWeight={600} sx={{ flexGrow: 1 }}>Users</Typography>
        <Button variant="contained" onClick={() => openDialog(null)}>Add user</Button>
      </Box>
      <TextField size="small" label="Search name / mobile" value={search} onChange={(e) => { setSearch(e.target.value); pager.reset(); }} sx={{ maxWidth: 320 }} />
      {(error || actionError) && <Alert severity="error" onClose={() => setActionError('')}>{error || actionError}</Alert>}
      <Card sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell><TableCell>Mobile</TableCell><TableCell>Email</TableCell><TableCell>Role</TableCell>
              <TableCell>Skills</TableCell><TableCell>Active</TableCell><TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {data?.items.map((u) => {
              const self = u.id === me?.id;
              return (
                <TableRow key={u.id}>
                  <TableCell>{u.name}{self && ' (you)'}</TableCell><TableCell>{u.mobile}</TableCell><TableCell>{u.email ?? '—'}</TableCell>
                  <TableCell>{label(u.role)}</TableCell><TableCell>{u.skills.join(', ') || '—'}</TableCell>
                  <TableCell><Switch checked={u.isActive} disabled={self} onChange={() => toggle(u)} /></TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    <Tooltip title="Edit"><IconButton size="small" onClick={() => openDialog(u)}><EditIcon fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title={self ? 'You cannot delete your own account' : u.canDelete ? 'Delete' : 'This user has transactions, so it cannot be deleted. Deactivate instead.'}>
                      <span><IconButton size="small" color="error" disabled={self || !u.canDelete} onClick={() => remove(u)}><DeleteIcon fontSize="small" /></IconButton></span>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              );
            })}
            {data?.items.length === 0 && <TableRow><TableCell colSpan={7} align="center">No users found</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Pager pager={pager} total={data?.total ?? 0} />
      </Card>

      <Dialog open={editing !== undefined} onClose={() => setEditing(undefined)} fullWidth maxWidth="sm">
        <DialogTitle>{editing ? `Edit ${editing.name}` : 'Add staff user'}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
          {err && <Alert severity="error">{err}</Alert>}
          <TextField label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <TextField label="Mobile" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: digits10(e.target.value) })} error={mobileInvalid(form.mobile)} helperText={MOBILE_HINT} slotProps={{ htmlInput: { maxLength: 10, inputMode: 'numeric' } }} />
          <TextField label="Email (optional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          {!editing && <TextField label="Temporary password (min 8)" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />}
          <TextField select label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}
            disabled={editing?.id === me?.id} helperText={editing?.id === me?.id ? 'You cannot change your own role' : undefined}>
            {ROLES.map((r) => <MenuItem key={r} value={r}>{label(r)}</MenuItem>)}
          </TextField>
          {form.role === 'ENGINEER' && <TextField label="Skills (comma separated)" value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} />}
          <TextField select label="TA/DA grade" value={form.taDaGrade} onChange={(e) => setForm({ ...form, taDaGrade: e.target.value })}
            helperText={grades && grades.filter((g) => g.grade !== 'DEFAULT').length === 0 ? 'No grades yet. Add them under TA/DA policy.' : 'Sets the TA/DA rates for this staff member'}>
            <MenuItem value="">Default policy</MenuItem>
            {[...new Set([...(grades ?? []).map((g) => g.grade).filter((g) => g !== 'DEFAULT'), ...(form.taDaGrade ? [form.taDaGrade] : [])])].map((g) => <MenuItem key={g} value={g}>{g}</MenuItem>)}
          </TextField>
        </DialogContent>
        <DialogActions><Button onClick={() => setEditing(undefined)}>Cancel</Button><Button variant="contained" disabled={!valid} onClick={save}>Save</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
