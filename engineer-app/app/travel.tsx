import { useEffect, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { api } from '../src/api';
import { Card, s } from '../src/ui';

interface Suggestion {
  date: string;
  visits: { ticketNo: string; customer: string; checkInAt: string }[];
  legs: { from: string; to: string; ticketNo: string; km: number }[];
  totalKm: number;
  note: string;
}

export default function Travel() {
  const [data, setData] = useState<Suggestion | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const today = new Date();
    const d = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    api<Suggestion>(`/me/travel-suggestion?date=${d}`).then(setData).catch((e: Error) => setError(e.message));
  }, []);

  return (
    <ScrollView style={s.screen}>
      {!!error && <Text style={{ margin: 12, color: 'red' }}>{error}</Text>}
      {data && (
        <>
          <Card>
            <Text style={s.h1}>{data.totalKm} km</Text>
            <Text style={s.muted}>{data.note}</Text>
          </Card>
          <Card>
            <Text style={s.h2}>Visits</Text>
            {data.visits.map((v) => (
              <Text key={v.ticketNo + v.checkInAt} style={s.text}>{new Date(v.checkInAt).toLocaleTimeString()} · {v.ticketNo} · {v.customer}</Text>
            ))}
          </Card>
          <Card>
            <Text style={s.h2}>Legs</Text>
            {data.legs.map((l, i) => <Text key={i} style={s.text}>{l.from} → {l.to}: {l.km} km</Text>)}
            {data.legs.length === 0 && <Text style={s.muted}>Need at least two check-ins today.</Text>}
          </Card>
          <Text style={[s.muted, { margin: 12 }]}>Enter these trips in your TA/DA claim on the web app.</Text>
        </>
      )}
    </ScrollView>
  );
}
