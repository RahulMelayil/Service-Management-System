import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { useAuth } from '../src/auth';
import { Btn, C, Field, s } from '../src/ui';

export default function Login() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await login(username, password);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[s.screen, { justifyContent: 'center', padding: 24 }]}>
      <View style={{ marginBottom: 32 }}>
        <Text style={[s.h1, { fontSize: 26, color: C.primary }]}>ServiceDesk</Text>
        <Text style={s.muted}>Engineer app</Text>
      </View>
      <Field label="Mobile number (10 digits)" value={username} onChangeText={(v) => setUsername(v.replace(/\D/g, '').slice(0, 10))} keyboardType="phone-pad" autoCapitalize="none" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry />
      {!!error && <Text style={{ color: C.danger, marginBottom: 8 }}>{error}</Text>}
      <Btn title="Sign in" onPress={submit} busy={busy} disabled={username.length !== 10 || !password} />
    </KeyboardAvoidingView>
  );
}
