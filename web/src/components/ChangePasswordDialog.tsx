import { useEffect, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from '@mui/material';
import { api, errorMessage } from '../api/client';

/** Lets anyone change their own password. Needs the current one, so a borrowed signed-in screen cannot lock them out. */
export function ChangePasswordDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) { setCurrent(''); setNext(''); setConfirm(''); setError(''); setDone(false); }
  }, [open]);

  const tooShort = next.length > 0 && next.length < 8;
  const mismatch = confirm.length > 0 && confirm !== next;
  const same = next.length > 0 && next === current;
  const valid = current.length > 0 && next.length >= 8 && next === confirm && next !== current;

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post('/auth/change-password', { currentPassword: current, newPassword: next });
      setDone(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Change password</DialogTitle>
      <DialogContent sx={{ display: 'grid', gap: 2, pt: '8px !important' }}>
        {done ? (
          <Alert severity="success">Your password has been changed. Use the new one the next time you sign in.</Alert>
        ) : (
          <>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField type="password" label="Current password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" autoFocus />
            <TextField type="password" label="New password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password"
              error={tooShort || same} helperText={same ? 'The new password must be different from the current one' : 'At least 8 characters'} />
            <TextField type="password" label="Confirm new password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password"
              error={mismatch} helperText={mismatch ? 'The two passwords do not match' : undefined} />
            <Typography variant="caption" color="text.secondary">Forgotten your current password? Ask the administrator to reset it.</Typography>
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose}>{done ? 'Close' : 'Cancel'}</Button>
        {!done && <Button variant="contained" disabled={!valid || busy} onClick={save}>Change password</Button>}
      </DialogActions>
    </Dialog>
  );
}
