import { useCallback, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { api, money, nice } from '../../src/api';
import { Badge, Btn, C, Card, Field, STATUS_COLOR, s } from '../../src/ui';

interface Detail {
  id: string;
  ticketNo: string;
  status: string;
  problem: string;
  resolution: string | null;
  createdAt: string;
  assignedTo: { name: string; mobile: string } | null;
  statusHistory: { id: string; toStatus: string; remarks: string | null; createdAt: string }[];
  totals: { total: number; paid: number; balance: number };
  feedback: { rating: number; comment: string | null } | null;
}

export default function RequestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [t, setT] = useState<Detail | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const load = useCallback(async () => {
    setT(await api<Detail>(`/tickets/${id}`));
  }, [id]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (!t) return <View style={s.screen}><Text style={[s.muted, { margin: 16 }]}>Loading…</Text></View>;
  const done = t.status === 'CLOSED' || t.status === 'INVOICED';

  const rate = async () => {
    try {
      await api(`/tickets/${id}/feedback`, { method: 'POST', body: { rating, comment: comment || undefined } });
      Alert.alert('Thank you!', 'Your feedback helps us improve.');
      await load();
    } catch (e) {
      Alert.alert('Not saved', (e as Error).message);
    }
  };

  return (
    <ScrollView style={s.screen} contentContainerStyle={{ paddingBottom: 32 }}>
      <Card>
        <View style={[s.row, { justifyContent: 'space-between' }]}>
          <Text style={s.h1}>{t.ticketNo}</Text>
          <Badge text={nice(t.status)} color={STATUS_COLOR[t.status] ?? C.muted} />
        </View>
        <Text style={[s.text, { marginTop: 8 }]}>{t.problem}</Text>
        {t.resolution && <Text style={[s.muted, { marginTop: 6 }]}>Work done: {t.resolution}</Text>}
      </Card>

      {t.assignedTo && (
        <Card>
          <Text style={s.h2}>Your engineer</Text>
          <Text style={s.text}>{t.assignedTo.name}</Text>
          {!done && <Btn title={`Call ${t.assignedTo.mobile}`} outline onPress={() => Linking.openURL(`tel:${t.assignedTo!.mobile}`)} />}
        </Card>
      )}

      {t.totals.total > 0 && (
        <Card>
          <Text style={s.h2}>Charges</Text>
          <Text style={s.text}>Total {money(t.totals.total)} · Paid {money(t.totals.paid)}</Text>
          {t.totals.balance > 0 && <Text style={{ color: C.danger, fontWeight: '700' }}>Balance due {money(t.totals.balance)}</Text>}
        </Card>
      )}

      <Card>
        <Text style={s.h2}>Progress</Text>
        {t.statusHistory.map((h) => (
          <View key={h.id} style={{ marginBottom: 8 }}>
            <Text style={[s.text, { fontWeight: '600' }]}>{nice(h.toStatus)}</Text>
            <Text style={s.muted}>{new Date(h.createdAt).toLocaleString()}{h.remarks ? ` · ${h.remarks}` : ''}</Text>
          </View>
        ))}
      </Card>

      {done && (
        <Card>
          <Text style={s.h2}>{t.feedback ? 'Your rating' : 'Rate our service'}</Text>
          <View style={s.row}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} disabled={!!t.feedback} onPress={() => setRating(n)}>
                <Text style={{ fontSize: 34, color: n <= (t.feedback?.rating ?? rating) ? '#f5a623' : C.border }}>★</Text>
              </Pressable>
            ))}
          </View>
          {t.feedback ? (
            !!t.feedback.comment && <Text style={s.text}>{t.feedback.comment}</Text>
          ) : (
            <>
              <Field label="Comments (optional)" value={comment} onChangeText={setComment} multiline />
              <Btn title="Submit rating" onPress={rate} />
            </>
          )}
        </Card>
      )}
    </ScrollView>
  );
}
