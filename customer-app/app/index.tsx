import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { api, nice } from '../src/api';
import { useAuth } from '../src/auth';
import { Badge, Btn, C, STATUS_COLOR, s } from '../src/ui';

interface Req {
  id: string;
  ticketNo: string;
  status: string;
  problem: string;
  createdAt: string;
  assignedTo: { name: string } | null;
}

export default function MyRequests() {
  const router = useRouter();
  const { logout } = useAuth();
  const [items, setItems] = useState<Req[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api<{ items: Req[] }>('/tickets?limit=50');
      setItems(r.items);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <View style={s.screen}>
      <Stack.Screen options={{
        headerRight: () => (
          <View style={{ flexDirection: 'row', gap: 16 }}>
            <Text style={{ color: '#fff', fontWeight: '600' }} onPress={() => router.push('/invoices')}>Invoices</Text>
            <Text style={{ color: '#fff', fontWeight: '600' }} onPress={logout}>Logout</Text>
          </View>
        ),
      }} />
      <View style={{ paddingHorizontal: 12 }}>
        <Btn title="+ New service request" onPress={() => router.push('/new')} />
      </View>
      <FlatList
        data={items}
        keyExtractor={(x) => x.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={!loading ? <Text style={[s.muted, { textAlign: 'center', marginTop: 40 }]}>No requests yet</Text> : null}
        renderItem={({ item }) => (
          <Pressable style={s.card} onPress={() => router.push(`/request/${item.id}`)}>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
              <Text style={[s.h2, { marginBottom: 0 }]}>{item.ticketNo}</Text>
              <Badge text={nice(item.status)} color={STATUS_COLOR[item.status] ?? C.muted} />
            </View>
            <Text style={[s.text, { marginTop: 6 }]} numberOfLines={2}>{item.problem}</Text>
            <Text style={s.muted}>
              {new Date(item.createdAt).toLocaleDateString()}{item.assignedTo ? ` · Engineer: ${item.assignedTo.name}` : ''}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}
