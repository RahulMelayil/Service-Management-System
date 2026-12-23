import { useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, IconButton, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import EditIcon from '@mui/icons-material/EditOutlined';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { fmtMoney } from '../utils/format';

interface Policy {
  id: string; grade: string; twoWheelerPerKm: string; fourWheelerPerKm: string; daLocal: string; daOutstation: string;
  lodgingCap: string; billRequiredAbove: string;
  staffCount: number; // staff on this grade
  canDelete: boolean; // false for DEFAULT and for grades staff are still on
}
const FIELDS = [
  ['grade', 'Grade'], ['twoWheelerPerKm', '2-wheeler ₹/km'], ['fourWheelerPerKm', '4-wheeler ₹/km'],
  ['daLocal', 'DA local ₹/day'], ['daOutstation', 'DA outstation ₹/day'], ['lodgingCap', 'Lodging cap ₹'], ['billRequiredAbove', 'Bill needed above ₹'],
] as const;
const blank: Record<string, string> = { grade: '', twoWheelerPerKm: '', fourWheelerPerKm: '', daLocal: '', daOutstation: '', lodgingCap: '0', billRequiredAbove: '200' };

export default function TadaPolicyPage() {
  const { data, reload } = useFetch<Policy[]>('/tada/policies');
  const [form, setForm] = useState<Record<string, string>>(blank);
  const [editing, setEditing] = useState<Policy | null>(null); // null = adding a new grade
  const [err, setErr] = useState('');

  const reset = () => { setEditing(null); setForm(blank); setErr(''); };

  const edit = (p: Policy) => {
    setEditing(p);
    setForm(Object.fromEntries(FIELDS.map(([k]) => [k, String(p[k])])));
    setErr('');
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  };

  const save = async () => {
    try {
      const body = Object.fromEntries(FIELDS.map(([k]) => [k, k === 'grade' ? form[k].trim() : Number(form[k] || 0)]));
      if (editing) await api.patch(`/tada/policies/${editing.id}`, body);
      else await api.post('/tada/policies', body);
      reset();
      await reload();
    } catch (e) { setErr(errorMessage(e)); }
  };

  const remove = async (p: Policy) => {
    if (!confirm(`Delete the "${p.grade}" policy? Claims already made keep their amounts.`)) return;
    try {
      await api.delete(`/tada/policies/${p.id}`);
      if (editing?.id === p.id) reset();
      await reload();
    } catch (e) { setErr(errorMessage(e)); }
  };

  const why = (p: Policy) => (p.grade === 'DEFAULT' ? 'The DEFAULT policy is the fallback for staff without a grade' : `${p.staffCount} staff are on this grade. Change their grade first.`);
  const valid = form.grade.trim() !== '' && ['twoWheelerPerKm', 'fourWheelerPerKm', 'daLocal', 'daOutstation'].every((k) => form[k] !== '' && Number(form[k]) >= 0);

  return (
    <Box sx={{ display: 'grid', gap: 2, maxWidth: 1000 }}>
      <Typography variant="h5" fontWeight={600}>TA/DA policy</Typography>
      <Typography color="text.secondary">Set a staff member's grade on their user record. Staff without a grade use the "DEFAULT" policy. Changed rates apply to lines added from now on.</Typography>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      <Card sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              {FIELDS.map(([, l]) => <TableCell key={l}>{l}</TableCell>)}
              <TableCell align="right">Staff</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {data?.map((p) => (
              <TableRow key={p.id} selected={editing?.id === p.id}>
                {FIELDS.map(([k]) => <TableCell key={k}>{k === 'grade' ? p.grade : fmtMoney(p[k])}</TableCell>)}
                <TableCell align="right">{p.staffCount}</TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                  <Tooltip title="Edit"><IconButton size="small" onClick={() => edit(p)}><EditIcon fontSize="small" /></IconButton></Tooltip>
                  <Tooltip title={p.canDelete ? 'Delete' : why(p)}>
                    <span><IconButton size="small" color="error" disabled={!p.canDelete} onClick={() => remove(p)}><DeleteIcon fontSize="small" /></IconButton></span>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
            {data?.length === 0 && <TableRow><TableCell colSpan={FIELDS.length + 2} align="center">No policies yet. Add a "DEFAULT" one below.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Card>
      <Card>
        <CardContent sx={{ display: 'grid', gap: 2 }}>
          <Typography variant="h6">{editing ? `Edit grade "${editing.grade}"` : 'Add a policy'}</Typography>
          {editing && editing.grade !== form.grade.trim() && editing.staffCount > 0 && (
            <Alert severity="info">Renaming the grade moves its {editing.staffCount} staff member(s) to "{form.grade.trim() || '…'}".</Alert>
          )}
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
            {FIELDS.map(([k, l]) => (
              <TextField key={k} size="small" label={l} type={k === 'grade' ? 'text' : 'number'} value={form[k] ?? ''}
                disabled={editing?.grade === 'DEFAULT' && k === 'grade'}
                onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
            ))}
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button variant="contained" disabled={!valid} onClick={save}>{editing ? 'Update policy' : 'Add policy'}</Button>
            {editing && <Button onClick={reset}>Cancel</Button>}
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}
