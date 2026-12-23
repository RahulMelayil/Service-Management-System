import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Alert, Box, Card, CardContent, MenuItem, Rating, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { useFetch } from '../hooks/useFetch';
import { usePager } from '../hooks/usePager';
import { useAuth } from '../auth/AuthContext';
import { Pager } from '../components/Pager';
import type { Paged, UserRow } from '../api/types';
import { fmtDateTime } from '../utils/format';

interface RatingRow {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  ticket: { id: string; ticketNo: string; problem: string; assignedTo: { id: string; name: string } | null; customer: { id: string; name: string } };
}
interface RatingList extends Paged<RatingRow> {
  summary: { count: number; average: number | null; byRating: Record<string, number> };
}

/** What customers said about the service: the average, how many gave each star count, and every rating with its comment. */
export default function RatingsPage() {
  const { hasRole } = useAuth();
  const manager = hasRole('SERVICE_HEAD');
  const pager = usePager();
  const [rating, setRating] = useState('');
  const [engineerId, setEngineerId] = useState('');
  const qs = new URLSearchParams({ page: String(pager.page + 1), limit: String(pager.limit) });
  if (rating) qs.set('rating', rating);
  if (engineerId && manager) qs.set('engineerId', engineerId);
  const { data, error } = useFetch<RatingList>(`/feedback?${qs}`);
  const { data: staff } = useFetch<Paged<UserRow>>(manager ? '/users?limit=100' : null);
  const s = data?.summary;

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Typography variant="h5" fontWeight={600}>Customer ratings</Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {s && (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(6, 1fr)' } }}>
          <Card><CardContent>
            <Typography variant="body2" color="text.secondary">Average rating</Typography>
            <Typography variant="h5" fontWeight={700}>{s.average ?? '—'}</Typography>
            <Typography variant="caption" color="text.secondary">{s.count} {s.count === 1 ? 'rating' : 'ratings'}</Typography>
          </CardContent></Card>
          {[5, 4, 3, 2, 1].map((n) => (
            <Card key={n} onClick={() => { setRating(rating === String(n) ? '' : String(n)); pager.reset(); }}
              sx={{ cursor: 'pointer', outline: rating === String(n) ? 2 : 0, outlineStyle: 'solid', outlineColor: 'primary.main' }}>
              <CardContent>
                <Rating value={n} max={5} readOnly size="small" />
                <Typography variant="h5" fontWeight={700}>{s.byRating[n] ?? 0}</Typography>
              </CardContent>
            </Card>
          ))}
        </Box>
      )}
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        <TextField size="small" select label="Stars" value={rating} onChange={(e) => { setRating(e.target.value); pager.reset(); }} sx={{ minWidth: 140 }}>
          <MenuItem value="">All ratings</MenuItem>
          {[5, 4, 3, 2, 1].map((n) => <MenuItem key={n} value={String(n)}>{n} {n === 1 ? 'star' : 'stars'}</MenuItem>)}
        </TextField>
        {manager && (
          <TextField size="small" select label="Engineer" value={engineerId} onChange={(e) => { setEngineerId(e.target.value); pager.reset(); }} sx={{ minWidth: 200 }}>
            <MenuItem value="">All engineers</MenuItem>
            {(staff?.items ?? []).filter((u) => u.role === 'ENGINEER' || u.role === 'SERVICE_HEAD').map((u) => <MenuItem key={u.id} value={u.id}>{u.name}</MenuItem>)}
          </TextField>
        )}
      </Box>
      <Card>
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Date</TableCell><TableCell>Request</TableCell><TableCell>Customer</TableCell><TableCell>Attended by</TableCell><TableCell>Rating</TableCell><TableCell>Comment</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {data?.items.map((r) => (
                <TableRow key={r.id} hover>
                  <TableCell>{fmtDateTime(r.createdAt)}</TableCell>
                  <TableCell><RouterLink to={`/tickets/${r.ticket.id}`}>{r.ticket.ticketNo}</RouterLink></TableCell>
                  <TableCell>{r.ticket.customer.name}</TableCell>
                  <TableCell>{r.ticket.assignedTo?.name ?? '—'}</TableCell>
                  <TableCell><Rating value={r.rating} readOnly size="small" /></TableCell>
                  <TableCell sx={{ maxWidth: 360 }}>{r.comment ?? <Typography component="span" color="text.disabled">—</Typography>}</TableCell>
                </TableRow>
              ))}
              {data && data.items.length === 0 && <TableRow><TableCell colSpan={6} align="center">No ratings yet</TableCell></TableRow>}
            </TableBody>
          </Table>
        </Box>
        {data && <Pager pager={pager} total={data.total} />}
      </Card>
    </Box>
  );
}
