import { useState } from 'react';
import { Alert, Box, Card, Checkbox, Chip, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography } from '@mui/material';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { label } from '../utils/format';

interface Matrix {
  sections: { key: string; label: string; description: string }[];
  roles: { role: string; sections: Record<string, boolean>; locked: string[] }[];
}

/** Admin: tick which dashboard sections each role can see. Changes apply the next time that person opens the dashboard. */
export default function DashboardAccessPage({ embedded }: { embedded?: boolean }) {
  const { data, setData, error } = useFetch<Matrix>('/dashboard/permissions');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState<string | null>(null);

  const toggle = async (role: string, section: string, allowed: boolean) => {
    setSaving(`${role}:${section}`);
    setErr('');
    try {
      const { data: m } = await api.put<Matrix>('/dashboard/permissions', { role, section, allowed });
      setData(m);
    } catch (e) { setErr(errorMessage(e)); } finally { setSaving(null); }
  };

  return (
    <Box sx={{ display: 'grid', gap: 2, maxWidth: 1000 }}>
      {!embedded && <Typography variant="h5" fontWeight={600}>Dashboard access</Typography>}
      <Typography color="text.secondary">
        Choose what each role sees on the dashboard. A section that is switched off is not just hidden: the figures are not sent to that person at all.
        The Super admin always sees everything. Customers can only ever be shown their own requests and invoices.
      </Typography>
      {(error || err) && <Alert severity="error" onClose={() => setErr('')}>{error || err}</Alert>}
      {data && (
        <Card sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Dashboard section</TableCell>
                {data.roles.map((r) => <TableCell key={r.role} align="center">{label(r.role)}</TableCell>)}
                <TableCell align="center">Super admin</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data.sections.map((s) => (
                <TableRow key={s.key} hover>
                  <TableCell sx={{ maxWidth: 420 }}>
                    <Typography fontWeight={600}>{s.label}</Typography>
                    <Typography variant="caption" color="text.secondary">{s.description}</Typography>
                  </TableCell>
                  {data.roles.map((r) => {
                    const locked = r.locked.includes(s.key);
                    return (
                      <TableCell key={r.role} align="center">
                        <Tooltip title={locked ? 'Customers cannot be shown company-wide figures' : ''}>
                          <span>
                            <Checkbox checked={!!r.sections[s.key]} disabled={locked || saving === `${r.role}:${s.key}`} onChange={(e) => toggle(r.role, s.key, e.target.checked)} />
                          </span>
                        </Tooltip>
                      </TableCell>
                    );
                  })}
                  <TableCell align="center"><Chip size="small" label="Always" /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      <Typography variant="body2" color="text.secondary">
        Note: engineers see their own requests and collections. If you turn on a company-wide section for engineers (invoices, estimates, analytics), they see the company's figures for it.
      </Typography>
    </Box>
  );
}
