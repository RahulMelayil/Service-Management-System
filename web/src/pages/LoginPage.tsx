import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { Alert, Box, Button, Checkbox, CircularProgress, FormControlLabel, TextField, Typography } from '@mui/material';
import { useAuth } from '../auth/AuthContext';
import { errorMessage } from '../api/client';
import { AuthShell, PasswordField } from '../components/AuthShell';
import { digits10, MOBILE_HINT, MOBILE_OK } from '../utils/phone';

const REMEMBER_KEY = 'rememberedStaffLogin';
/** The mobile number kept by "Remember me". An email kept from before is ignored: only mobile numbers sign in now. */
const remembered = () => { try { const v = localStorage.getItem(REMEMBER_KEY) ?? ''; return MOBILE_OK.test(v) ? v : ''; } catch { return ''; } };

/** Staff sign-in. Customers have their own screen at /customer, where they can also create an account. */
export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [mobile, setMobile] = useState(remembered);
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(() => remembered() !== '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const signIn = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(mobile, password);
      try { if (remember) localStorage.setItem(REMEMBER_KEY, mobile); else localStorage.removeItem(REMEMBER_KEY); } catch { /* storage unavailable */ }
      navigate('/');
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <AuthShell current="staff" title="Welcome Back, Team!" subtitle="Your IT Workspace Starts Here."
      description="Manage service requests, monitor tickets, and deliver exceptional customer support." secureNote="Authorized Personnel Only">
      {error && <Alert severity="error">{error}</Alert>}
      <Box component="form" onSubmit={signIn} sx={{ display: 'grid', gap: 2 }}>
        <TextField label="Mobile Number" type="tel" value={mobile} onChange={(e) => setMobile(digits10(e.target.value))} autoComplete="username" required
          error={mobile !== '' && !MOBILE_OK.test(mobile)} helperText={mobile !== '' && !MOBILE_OK.test(mobile) ? MOBILE_HINT : 'Your registered 10-digit mobile number'} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
        <PasswordField label="Password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        <FormControlLabel control={<Checkbox size="small" checked={remember} onChange={(e) => setRemember(e.target.checked)} />} label={<Typography variant="body2">Remember me</Typography>} sx={{ mt: -1 }} />
        <Button type="submit" variant="contained" size="large" disabled={busy || !MOBILE_OK.test(mobile)} sx={{ py: 1.4 }}>
          {busy ? <CircularProgress size={22} color="inherit" /> : 'Staff Sign In'}
        </Button>
      </Box>
      <Typography variant="body2" align="center" color="text.secondary">Forgot your password? Ask the admin to reset it.</Typography>
    </AuthShell>
  );
}
