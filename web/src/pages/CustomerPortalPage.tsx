import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { Alert, Box, Button, Checkbox, CircularProgress, FormControlLabel, Link, TextField, Typography } from '@mui/material';
import { useAuth } from '../auth/AuthContext';
import { api, errorMessage } from '../api/client';
import { digits10, MOBILE_OK } from '../utils/phone';
import { AuthShell, PasswordField } from '../components/AuthShell';

const REMEMBER_KEY = 'rememberedCustomerMobile';
const remembered = () => { try { return localStorage.getItem(REMEMBER_KEY) ?? ''; } catch { return ''; } };

type Mode = 'login' | 'register' | 'forgot' | 'reset';

/** The customers' own door: sign in, create an account, or reset a forgotten password with a code sent to their mobile. */
export default function CustomerPortalPage() {
  const { user, login, setSession } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState(remembered);
  const [remember, setRemember] = useState(() => remembered() !== '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [nameTaken, setNameTaken] = useState(false); // the company name is already registered
  const [wait, setWait] = useState(0); // seconds before another code can be asked for

  useEffect(() => {
    if (wait <= 0) return;
    const h = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(h);
  }, [wait]);

  useEffect(() => {
    if (mode !== 'register' || name.trim().length < 2) { setNameTaken(false); return; }
    const h = setTimeout(() => {
      api.get<{ exists: boolean }>('/auth/check-name', { params: { name: name.trim() } }).then((r) => setNameTaken(r.data.exists)).catch(() => setNameTaken(false));
    }, 400);
    return () => clearTimeout(h);
  }, [name, mode]);

  if (user) return <Navigate to="/" replace />;

  const wrap = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try { await fn(); } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };
  const go = (m: Mode) => { setMode(m); setError(''); setInfo(''); setPassword(''); setConfirm(''); setCode(''); };
  const badMobile = mobile.length > 0 && !MOBILE_OK.test(mobile);
  const mobileField = (help: string) => (
    <TextField label={mode === 'login' ? 'Registered Mobile Number' : 'Mobile number'} value={mobile} onChange={(e) => setMobile(digits10(e.target.value))} error={badMobile} helperText={help}
      autoComplete="tel" slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 10 } }} required />
  );

  const signIn = (e: FormEvent) => {
    e.preventDefault();
    void wrap(async () => {
      await login(mobile, password);
      try { if (remember) localStorage.setItem(REMEMBER_KEY, mobile); else localStorage.removeItem(REMEMBER_KEY); } catch { /* storage unavailable */ }
      navigate('/');
    });
  };
  const register = (e: FormEvent) => {
    e.preventDefault();
    void wrap(async () => {
      if (password !== confirm) throw new Error('Passwords do not match');
      const { data } = await api.post('/auth/register', { name: name.trim(), mobile, email: email.trim() || undefined, password });
      setSession(data);
      navigate('/');
    });
  };
  const sendCode = (e?: FormEvent) => {
    e?.preventDefault();
    void wrap(async () => {
      await api.post('/auth/forgot-password', { mobile });
      setMode('reset');
      setCode('');
      setWait(30);
      setInfo(`If ${mobile} has an account, a 6-digit code is on its way. It is valid for 10 minutes.`);
    });
  };
  const reset = (e: FormEvent) => {
    e.preventDefault();
    void wrap(async () => {
      if (password !== confirm) throw new Error('Passwords do not match');
      await api.post('/auth/reset-password', { mobile, code, newPassword: password });
      go('login');
      setInfo('Your password has been changed. Please sign in with the new password.');
    });
  };

  const titles: Record<Mode, string> = {
    login: 'Customer sign in', register: 'Create your customer account', forgot: 'Forgot your password?', reset: 'Enter the code and a new password',
  };

  const help = 'Have a question or technical issue? Submit your request, and our team will assist you.';
  const intro: Record<Mode, { title: string; subtitle: string; description?: string }> = {
    login: { title: 'Welcome to Customer Support', subtitle: "We're here to keep your business running smoothly.", description: 'Submit service requests, track progress, and get expert assistance whenever you need it.' },
    register: { title: titles.register, subtitle: help },
    forgot: { title: titles.forgot, subtitle: help },
    reset: { title: titles.reset, subtitle: help },
  };

  return (
    <AuthShell current="customer" {...intro[mode]}>
          {error && <Alert severity="error">{error}</Alert>}
          {info && <Alert severity="success">{info}</Alert>}

          {mode === 'login' && (
            <Box component="form" onSubmit={signIn} sx={{ display: 'grid', gap: 2 }}>
              {mobileField('The 10-digit number you registered with')}
              <PasswordField label="Password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
              <FormControlLabel control={<Checkbox size="small" checked={remember} onChange={(e) => setRemember(e.target.checked)} />} label={<Typography variant="body2">Remember me</Typography>} sx={{ mt: -1 }} />
              <Button type="submit" variant="contained" size="large" disabled={busy || !MOBILE_OK.test(mobile)}>{busy ? <CircularProgress size={22} color="inherit" /> : 'Sign In'}</Button>
              <Typography variant="body2" align="center"><Link component="button" type="button" onClick={() => go('forgot')}>Forgot password?</Link></Typography>
              <Typography variant="body2" align="center">New customer? <Link component="button" type="button" onClick={() => go('register')}>Create an account</Link></Typography>
            </Box>
          )}

          {mode === 'register' && (
            <Box component="form" onSubmit={register} sx={{ display: 'grid', gap: 2 }}>
              <TextField label="Your name / company name" value={name} onChange={(e) => setName(e.target.value)} slotProps={{ htmlInput: { minLength: 2, maxLength: 80 } }} required
                error={nameTaken} helperText={nameTaken ? 'This name is already registered. Please sign in instead, or contact us if you cannot get in.' : undefined} />
              {mobileField('10 digits. You will use this to sign in and to reset your password.')}
              <TextField label="Email (optional)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              <PasswordField label="Password" value={password} onChange={(e) => setPassword(e.target.value)} helperText="At least 8 characters" autoComplete="new-password" slotProps={{ htmlInput: { minLength: 8 } }} required />
              <PasswordField label="Confirm password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
              <Button type="submit" variant="contained" size="large" disabled={busy || nameTaken || !MOBILE_OK.test(mobile)}>Create account</Button>
              <Typography variant="body2" align="center">Already registered? <Link component="button" type="button" onClick={() => go('login')}>Sign in</Link></Typography>
            </Box>
          )}

          {mode === 'forgot' && (
            <Box component="form" onSubmit={sendCode} sx={{ display: 'grid', gap: 2 }}>
              {mobileField('We will text a 6-digit code to this number')}
              <Button type="submit" variant="contained" size="large" disabled={busy || !MOBILE_OK.test(mobile)}>Send code</Button>
              <Typography variant="body2" align="center"><Link component="button" type="button" onClick={() => go('login')}>Back to sign in</Link></Typography>
            </Box>
          )}

          {mode === 'reset' && (
            <Box component="form" onSubmit={reset} sx={{ display: 'grid', gap: 2 }}>
              <TextField label="6-digit code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} autoComplete="one-time-code" autoFocus
                slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 6 } }} required />
              <PasswordField label="New password" value={password} onChange={(e) => setPassword(e.target.value)} helperText="At least 8 characters" autoComplete="new-password" slotProps={{ htmlInput: { minLength: 8 } }} required />
              <PasswordField label="Confirm new password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
              <Button type="submit" variant="contained" size="large" disabled={busy || code.length !== 6}>Change password</Button>
              <Typography variant="body2" align="center">
                Did not get it?{' '}
                {wait > 0 ? `You can ask again in ${wait}s` : <Link component="button" type="button" onClick={() => sendCode()}>Send a new code</Link>}
              </Typography>
              <Typography variant="body2" align="center"><Link component="button" type="button" onClick={() => go('login')}>Back to sign in</Link></Typography>
            </Box>
          )}

    </AuthShell>
  );
}
