import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { api, nice } from '../src/api';
import { useAuth } from '../src/auth';
import { pendingActions } from '../src/offline';
import { Badge, C, STATUS_COLOR, s } from '../src/ui';

interface Job {
  id: string;
  ticketNo: string;
  status: string;
  priority: string;
  problem: string;
  slaDueAt: string | null;
  customer: { name: string; mobile: string };
  asset: { product: { brand: string; model: string } } | null;
}

export default function Jobs() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await api<{ items: Job[] }>('/tickets?open=true&limit=50');
      setJobs(r.items);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
      setPending((await pendingActions()).length);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <View style={s.screen}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 16 }}>
              <Text style={{ color: '#fff', fontWeight: '600' }} onPress={() => router.push('/travel')}>Travel</Text>
              <Text style={{ color: '#fff', fontWeight: '600' }} onPress={logout}>Logout</Text>
            </View>
          ),
        }}
      />
      <Text style={[s.muted, { marginHorizontal: 12, marginTop: 12 }]}>Hello {user?.name} · {jobs.length} open job(s)</Text>
      {pending > 0 && <Text style={{ marginHorizontal: 12, color: C.warning }}>{pending} update(s) waiting for network</Text>}
      {!!error && <Text style={{ marginHorizontal: 12, color: C.danger }}>{error}</Text>}
      <FlatList
        data={jobs}
        keyExtractor={(j) => j.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={!loading ? <Text style={[s.muted, { textAlign: 'center', marginTop: 40 }]}>No open jobs. Pull down to refresh.</Text> : null}
        renderItem={({ item }) => {
          const overdue = item.slaDueAt && new Date(item.slaDueAt) < new Date();
          return (
            <Pressable onPress={() => router.push(`/job/${item.id}`)} style={s.card}>
              <View style={[s.row, { justifyContent: 'space-between' }]}>
                <Text style={[s.h2, { marginBottom: 0, color: overdue ? C.danger : C.text }]}>{item.ticketNo}</Text>
                <Badge text={nice(item.status)} color={STATUS_COLOR[item.status] ?? C.muted} />
              </View>
              <Text style={[s.text, { fontWeight: '600', marginTop: 6 }]}>{item.customer.name}</Text>
              {item.asset && <Text style={s.muted}>{item.asset.product.brand} {item.asset.product.model}</Text>}
              <Text style={s.text} numberOfLines={2}>{item.problem}</Text>
              <Text style={s.muted}>{nice(item.priority)} priority{overdue ? ' · OVERDUE' : ''}</Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}
