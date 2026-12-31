import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useAuth } from '../src/auth';
import { Btn, C, Field, s } from '../src/ui';

const MOBILE_RE = /^[6-9]\d{9}$/;

export default function Login() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const switchMode = (m: 'login' | 'register') => { setMode(m); setError(''); setPassword(''); setConfirm(''); };

  const canRegister = name.trim().length >= 2 && MOBILE_RE.test(mobile) && password.length >= 8 && password === confirm;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.screen}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }} keyboardShouldPersistTaps="handled">
        <View style={{ marginBottom: 32 }}>
          <Text style={[s.h1, { fontSize: 26, color: C.primary }]}>ServiceDesk Care</Text>
          <Text style={s.muted}>{mode === 'login' ? 'Sign in to track your service requests' : 'Create your customer account'}</Text>
        </View>

        {mode === 'login' ? (
          <>
            <Field label="Mobile number (10 digits)" value={username} onChangeText={(v) => setUsername(v.replace(/\D/g, '').slice(0, 10))} keyboardType="phone-pad" />
            <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry />
            <Btn title="Sign in" busy={busy} disabled={username.length !== 10 || password.length < 6} onPress={() => run(() => login(username, password))} />
            <Btn title="New customer? Create an account" outline onPress={() => switchMode('register')} />
          </>
        ) : (
          <>
            <Field label="Your name / company name" value={name} onChangeText={setName} />
            <Field label="Mobile number" value={mobile} onChangeText={(v) => setMobile(v.replace(/\D/g, '').slice(0, 10))} keyboardType="phone-pad" />
            <Field label="Email (optional)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
            <Field label="Password (min 8 characters)" value={password} onChangeText={setPassword} secureTextEntry />
            <Field label="Confirm password" value={confirm} onChangeText={setConfirm} secureTextEntry />
            {!!confirm && password !== confirm && <Text style={{ color: C.danger, marginBottom: 8 }}>Passwords do not match</Text>}
            <Btn
              title="Create account"
              busy={busy}
              disabled={!canRegister}
              onPress={() => run(() => register({ name: name.trim(), mobile, email: email.trim() || undefined, password }))}
            />
            <Btn title="Already registered? Sign in" outline onPress={() => switchMode('login')} />
          </>
        )}
        {!!error && <Text style={{ color: C.danger, marginTop: 12 }}>{error}</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
