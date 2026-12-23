import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Checkbox, FormControlLabel, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import type { Priority } from '../api/types';
import { label } from '../utils/format';

interface SlaRow { priority: Priority; hours: number }

const hoursText = (h: number) => (h >= 48 && h % 24 === 0 ? `${h / 24} days` : h === 24 ? '1 day' : `${h} hours`);

/** How long each priority has before it counts as overdue. */
export default function SlaPage() {
  const { data, error, reload } = useFetch<SlaRow[]>('/sla');
  const [hours, setHours] = useState<Record<string, string>>({});
  const [applyToOpen, setApplyToOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (data) setHours(Object.fromEntries(data.map((r) => [r.priority, String(r.hours)]))); }, [data]);

  const valid = !!data && data.every((r) => Number.isInteger(Number(hours[r.priority])) && Number(hours[r.priority]) >= 1 && Number(hours[r.priority]) <= 2160);
  const changed = !!data && data.some((r) => Number(hours[r.priority]) !== r.hours);

  const save = async () => {
    setBusy(true); setErr(''); setMsg('');
    try {
      await api.put('/sla', { items: data!.map((r) => ({ priority: r.priority, hours: Number(hours[r.priority]) })), applyToOpen });
      await reload();
      setMsg(applyToOpen ? 'Saved. Open requests now use the new times too.' : 'Saved. New requests will use these times.');
    } catch (e) { setErr(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Box sx={{ display: 'grid', gap: 2, maxWidth: 640 }}>
      <Typography variant="h5" fontWeight={600}>SLA time</Typography>
      <Typography color="text.secondary">
        The time allowed to resolve a request, counted from when it was raised. A request still open after that is shown as overdue on the dashboard and in alerts.
      </Typography>
      {(error || err) && <Alert severity="error" onClose={() => setErr('')}>{error || err}</Alert>}
      {msg && <Alert severity="success" onClose={() => setMsg('')}>{msg}</Alert>}
      <Card>
        <CardContent sx={{ display: 'grid', gap: 2 }}>
          <Table size="small">
            <TableHead><TableRow><TableCell>Priority</TableCell><TableCell>Hours allowed</TableCell><TableCell>That is</TableCell></TableRow></TableHead>
            <TableBody>
              {data?.map((r) => (
                <TableRow key={r.priority}>
                  <TableCell sx={{ fontWeight: 600 }}>{label(r.priority)}</TableCell>
                  <TableCell>
                    <TextField size="small" type="number" value={hours[r.priority] ?? ''} onChange={(e) => setHours({ ...hours, [r.priority]: e.target.value })}
                      error={hours[r.priority] !== undefined && !(Number(hours[r.priority]) >= 1 && Number(hours[r.priority]) <= 2160)}
                      slotProps={{ htmlInput: { min: 1, max: 2160 } }} sx={{ width: 120 }} />
                  </TableCell>
                  <TableCell>{Number(hours[r.priority]) >= 1 ? hoursText(Number(hours[r.priority])) : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <FormControlLabel control={<Checkbox checked={applyToOpen} onChange={(e) => setApplyToOpen(e.target.checked)} />}
            label="Also recalculate the due time of requests that are still open" />
          <Box><Button variant="contained" disabled={busy || !valid || (!changed && !applyToOpen)} onClick={save}>Save</Button></Box>
        </CardContent>
      </Card>
    </Box>
  );
}
