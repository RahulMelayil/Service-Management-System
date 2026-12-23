import { Fragment, useState } from 'react';
import { Alert, Box, Card, Checkbox, Chip, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, Tooltip, Typography } from '@mui/material';
import { api, errorMessage } from '../api/client';
import { useFetch } from '../hooks/useFetch';
import { label } from '../utils/format';
import DashboardAccessPage from './DashboardAccessPage';

interface Matrix {
  modules: { key: string; label: string; group: string; description: string }[];
  roles: { role: string; modules: Record<string, boolean>; locked: string[] }[];
}

/** Which menus and pages each role can open. Switched-off pages are refused by the server too, not just hidden. */
function MenuAccess() {
  const { data, setData, error } = useFetch<Matrix>('/access/modules');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState<string | null>(null);

  const toggle = async (role: string, module: string, allowed: boolean) => {
    setSaving(`${role}:${module}`);
    setErr('');
    try {
      const { data: m } = await api.put<Matrix>('/access/modules', { role, module, allowed });
      setData(m);
    } catch (e) { setErr(errorMessage(e)); } finally { setSaving(null); }
  };

  const groups = data ? [...new Set(data.modules.map((m) => m.group))] : [];

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Typography color="text.secondary">
        Choose which pages each role can open. A page that is switched off disappears from that role's menu and is refused by the server as well.
        The Dashboard and the Service requests list are always there for everyone, showing only what that person is allowed to see.
        The Super admin has everything, and Users, TA/DA policy, Role access and the Audit log are for the Super admin only. Changes reach people within a couple of minutes.
      </Typography>
      {(error || err) && <Alert severity="error" onClose={() => setErr('')}>{error || err}</Alert>}
      {data && (
        <Card sx={{ overflowX: 'auto' }}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Page</TableCell>
                {data.roles.map((r) => <TableCell key={r.role} align="center">{label(r.role)}</TableCell>)}
                <TableCell align="center">Super admin</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {groups.map((g) => (
                <Fragment key={g}>
                  <TableRow>
                    <TableCell colSpan={data.roles.length + 2} sx={{ bgcolor: 'action.hover', fontWeight: 700, fontSize: '0.72rem', letterSpacing: '0.07em', textTransform: 'uppercase' }}>{g}</TableCell>
                  </TableRow>
                  {data.modules.filter((m) => m.group === g).map((m) => (
                    <TableRow key={m.key} hover>
                      <TableCell sx={{ maxWidth: 440 }}>
                        <Typography fontWeight={600}>{m.label}</Typography>
                        <Typography variant="caption" color="text.secondary">{m.description}</Typography>
                      </TableCell>
                      {data.roles.map((r) => {
                        const locked = r.locked.includes(m.key);
                        return (
                          <TableCell key={r.role} align="center">
                            <Tooltip title={locked ? (r.role === 'CUSTOMER' ? 'Customers only use their own portal pages' : 'This page is for customers only') : ''}>
                              <span>
                                <Checkbox checked={!!r.modules[m.key]} disabled={locked || saving === `${r.role}:${m.key}`} onChange={(e) => toggle(r.role, m.key, e.target.checked)} />
                              </span>
                            </Tooltip>
                          </TableCell>
                        );
                      })}
                      <TableCell align="center"><Chip size="small" label="Always" /></TableCell>
                    </TableRow>
                  ))}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </Box>
  );
}

export default function RoleAccessPage() {
  const [tab, setTab] = useState(0);
  return (
    <Box sx={{ display: 'grid', gap: 2, maxWidth: 1050 }}>
      <Typography variant="h5">Role access</Typography>
      <Tabs value={tab} onChange={(_, v) => setTab(v)}>
        <Tab label="Menus and pages" />
        <Tab label="Dashboard sections" />
      </Tabs>
      {tab === 0 ? <MenuAccess /> : <DashboardAccessPage embedded />}
    </Box>
  );
}
