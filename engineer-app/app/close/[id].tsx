import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import SignatureScreen, { type SignatureViewRef } from 'react-native-signature-canvas';
import { api } from '../../src/api';
import { Btn, C, Card, Field, s } from '../../src/ui';

const MODES = ['CASH', 'UPI', 'CARD', 'CHEQUE', 'CREDIT'] as const;

export default function CloseCall() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const sigRef = useRef<SignatureViewRef>(null);
  const [resolution, setResolution] = useState('');
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<(typeof MODES)[number]>('CASH');
  const [reference, setReference] = useState('');
  const [billNo, setBillNo] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [cost, setCost] = useState('');
  const [signature, setSignature] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [scrollEnabled, setScrollEnabled] = useState(true);

  useEffect(() => {
    api<{ totals: { balance: number } }>(`/tickets/${id}`)
      .then((t) => {
        setAmount(t.totals.balance > 0 ? String(t.totals.balance) : '');
      })
      .catch(() => undefined);
  }, [id]);

  const submit = async () => {
    const bad = (v: string) => v.trim() === '' || !(Number(v) >= 0);
    if (billNo.trim() === '' || bad(billAmount) || bad(cost)) return Alert.alert('Bill details needed', 'Enter the bill number, bill amount and cost.');
    if (mode !== 'CREDIT' && bad(amount)) return Alert.alert('Amount needed', 'Enter the amount collected, or choose "Not paid".');
    const collected = mode === 'CREDIT' ? 0 : Number(amount);
    if (!signature) return Alert.alert('Signature needed', 'Ask the customer to sign and tap "Save signature".');
    setBusy(true);
    try {
      await api(`/tickets/${id}/signature`, { method: 'POST', body: { dataUrl: signature } });
      await api(`/tickets/${id}/close`, {
        method: 'POST',
        body: {
          resolution,
          billNo: billNo.trim(),
          billAmount: Number(billAmount),
          cost: Number(cost),
          amountCollected: collected,
          payments: collected > 0 ? [{ amount: collected, mode, reference: reference || undefined }] : undefined,
        },
      });
      Alert.alert('Call closed', 'The customer will receive an SMS summary.');
      router.replace('/');
    } catch (e) {
      Alert.alert('Could not close', (e as Error).message + '\n\nClosing needs network. Try again when online.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={s.screen} scrollEnabled={scrollEnabled} contentContainerStyle={{ paddingBottom: 32 }}>
      <Card>
        <Field label="Work done / resolution" value={resolution} onChangeText={setResolution} multiline />
      </Card>
      <Card>
        <Text style={s.h2}>Bill details</Text>
        <Field label="Bill number" value={billNo} onChangeText={setBillNo} />
        <Field label="Bill amount (₹)" value={billAmount} onChangeText={setBillAmount} keyboardType="decimal-pad" />
        <Field label="Cost (₹)" value={cost} onChangeText={setCost} keyboardType="decimal-pad" />
      </Card>
      <Card>
        <Text style={s.h2}>Amount collected</Text>
        <View style={[s.row, { flexWrap: 'wrap', marginBottom: 8 }]}>
          {MODES.map((m) => (
            <Pressable key={m} onPress={() => setMode(m)}
              style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: C.primary, backgroundColor: mode === m ? C.primary : 'transparent' }}>
              <Text style={{ color: mode === m ? '#fff' : C.primary, fontWeight: '600' }}>{m === 'CREDIT' ? 'Not paid' : m}</Text>
            </Pressable>
          ))}
        </View>
        {mode !== 'CREDIT' && (
          <>
            <Field label="Amount collected (₹)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
            {mode !== 'CASH' && <Field label="Reference (UPI / cheque no.)" value={reference} onChangeText={setReference} />}
          </>
        )}
      </Card>
      <Card>
        <Text style={s.h2}>Customer signature</Text>
        {signature ? (
          <View>
            <Text style={{ color: C.success, marginBottom: 8 }}>Signature captured ✓</Text>
            <Btn title="Sign again" outline onPress={() => setSignature(null)} />
          </View>
        ) : (
          <View style={{ height: 220, borderWidth: 1, borderColor: C.border, borderRadius: 8, overflow: 'hidden' }}>
            <SignatureScreen
              ref={sigRef}
              onOK={(img) => setSignature(img)}
              onBegin={() => setScrollEnabled(false)}
              onEnd={() => setScrollEnabled(true)}
              descriptionText="Customer signs here"
              clearText="Clear"
              confirmText="Save signature"
              webStyle=".m-signature-pad--footer { margin: 0 8px; } body,html { height: 100%; }"
            />
          </View>
        )}
      </Card>
      <View style={{ marginHorizontal: 12, marginTop: 12 }}>
        <Btn title="Close call" color={C.success} busy={busy} onPress={submit} disabled={resolution.trim().length < 5} />
      </View>
    </ScrollView>
  );
}
