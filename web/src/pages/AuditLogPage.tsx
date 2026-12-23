import { Fragment, useState } from 'react';
import { Alert, Box, Card, Chip, Collapse, IconButton, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { Pager } from '../components/Pager';
import type { AuditEntry, Paged } from '../api/types';
import { fmtDateTime, label } from '../utils/format';

const ACTION_COLOR = (a: string) => (a === 'DELETE' ? 'error' : a === 'UPDATE' ? 'info' : 'warning') as 'error' | 'info' | 'warning';

/** "creditDays" -> "Credit days" */
const humanize = (k: string) => k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

function show(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (Array.isArray(v)) return v.length ? v.map(show).join('; ') : '—';
  if (typeof v === 'object') return JSON.stringify(v);
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return fmtDateTime(v);
  return String(v);
}

function Details({ e }: { e: AuditEntry }) {
  const changes = (e.changes ?? {}) as Record<string, unknown>;
  const isDelete = e.action === 'DELETE';
  const entries = Object.entries(changes);
  return (
    <Box sx={{ p: 2, bgcolor: 'grey.50', display: 'grid', gap: 1.5 }}>
      {entries.length === 0 && <Typography variant="body2" color="text.secondary">No field values were recorded for this action{e.request ? ', see what was submitted below' : ''}.</Typography>}
      {entries.length > 0 && (
        <Box sx={{ overflowX: 'auto' }}>
          <Typography variant="overline">{isDelete ? 'The record as it was when deleted' : 'What changed'}</Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Field</TableCell>
                {isDelete ? <TableCell>Value</TableCell> : <><TableCell>Before</TableCell><TableCell>After</TableCell></>}
              </TableRow>
            </TableHead>
            <TableBody>
              {entries.map(([k, v]) => {
                const c = v as { from: unknown; to: unknown };
                return (
                  <TableRow key={k}>
                    <TableCell sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{humanize(k)}</TableCell>
                    {isDelete ? (
                      <TableCell sx={{ wordBreak: 'break-word' }}>{show(v)}</TableCell>
                    ) : (
                      <>
                        <TableCell sx={{ color: 'error.main', wordBreak: 'break-word' }}>{show(c.from)}</TableCell>
                        <TableCell sx={{ color: 'success.main', wordBreak: 'break-word' }}>{show(c.to)}</TableCell>
                      </>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Box>
      )}
      {!!e.request && (
        <Box>
          <Typography variant="overline">Submitted</Typography>
          <Typography variant="body2" sx={{ fontFamily: 'monospace', wordBreak: 'break-word' }}>{JSON.stringify(e.request)}</Typography>
        </Box>
      )}
      <Typography variant="caption" color="text.secondary">{e.method} {e.path}{e.ip ? ` · from ${e.ip}` : ''}</Typography>
    </Box>
  );
}

export default function AuditLogPage() {
  const pager = usePager();
  const [search, setSearch] = useState('');
  const [entity, setEntity] = useState('');
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const { data: facets } = useFetch<{ entities: string[]; actions: string[] }>('/audit-logs/facets');

  const qs = new URLSearchParams({ page: String(pager.page + 1), limit: String(pager.limit) });
  if (search) qs.set('search', search);
  if (entity) qs.set('entity', entity);
  if (action) qs.set('action', action);
  if (from) qs.set('from', from);
  if (to) qs.set('to', to);
  const { data, error } = useFetch<Paged<AuditEntry>>(`/audit-logs?${qs}`);

  const filter = <T,>(set: (v: T) => void) => (e: { target: { value: unknown } }) => { set(e.target.value as T); pager.reset(); };

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Typography variant="h5" fontWeight={600}>Audit log</Typography>
      <Typography color="text.secondary">Every edit and deletion, with who made it, when, and what the values were before and after. Entries cannot be changed or removed.</Typography>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        <TextField size="small" label="Search record / user" value={search} onChange={filter(setSearch)} sx={{ minWidth: 220 }} />
        <TextField size="small" select label="Record type" value={entity} onChange={filter(setEntity)} sx={{ minWidth: 170 }}>
          <MenuItem value="">All</MenuItem>
          {facets?.entities.map((x) => <MenuItem key={x} value={x}>{x}</MenuItem>)}
        </TextField>
        <TextField size="small" select label="Action" value={action} onChange={filter(setAction)} sx={{ minWidth: 160 }}>
          <MenuItem value="">All</MenuItem>
          {facets?.actions.map((x) => <MenuItem key={x} value={x}>{label(x)}</MenuItem>)}
        </TextField>
        <TextField size="small" type="date" label="From" value={from} onChange={filter(setFrom)} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField size="small" type="date" label="To" value={to} onChange={filter(setTo)} slotProps={{ inputLabel: { shrink: true } }} />
      </Box>
      {error && <Alert severity="error">{error}</Alert>}
      <Card sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow><TableCell /><TableCell>When</TableCell><TableCell>By</TableCell><TableCell>Action</TableCell><TableCell>Record</TableCell><TableCell>Part</TableCell></TableRow>
          </TableHead>
          <TableBody>
            {data?.items.map((e) => (
              <Fragment key={e.id}>
                <TableRow hover sx={{ cursor: 'pointer', '& > td': { borderBottom: open === e.id ? 0 : undefined } }} onClick={() => setOpen(open === e.id ? null : e.id)}>
                  <TableCell padding="checkbox">
                    <IconButton size="small" sx={{ transform: open === e.id ? 'rotate(180deg)' : undefined }}><ExpandMoreIcon fontSize="small" /></IconButton>
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmtDateTime(e.at)}</TableCell>
                  <TableCell>{e.userName}<Typography variant="caption" color="text.secondary" display="block">{label(e.userRole)}</Typography></TableCell>
                  <TableCell><Chip size="small" color={ACTION_COLOR(e.action)} label={label(e.action)} /></TableCell>
                  <TableCell>{e.entity}<Typography variant="body2" fontWeight={600}>{e.label ?? '—'}</Typography></TableCell>
                  <TableCell>{e.detail ?? '—'}</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell colSpan={6} sx={{ p: 0, borderBottom: open === e.id ? undefined : 0 }}>
                    <Collapse in={open === e.id} unmountOnExit><Details e={e} /></Collapse>
                  </TableCell>
                </TableRow>
              </Fragment>
            ))}
            {data?.items.length === 0 && <TableRow><TableCell colSpan={6} align="center">No entries found</TableCell></TableRow>}
          </TableBody>
        </Table>
        <Pager pager={pager} total={data?.total ?? 0} />
      </Card>
    </Box>
  );
}
