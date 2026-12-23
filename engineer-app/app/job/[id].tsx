import { useCallback, useState } from 'react';
import { Alert, FlatList, Image, Linking, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import { accessToken, api, API_URL, money, nice } from '../../src/api';
import { sendOrQueue } from '../../src/offline';
import { Badge, Btn, C, Card, Field, STATUS_COLOR, s } from '../../src/ui';

interface Ticket {
  id: string;
  ticketNo: string;
  status: string;
  serviceType: string;
  priority: string;
  problem: string;
  customer: { name: string; mobile: string; address: string | null; city: string | null };
  asset: { serialNo: string | null; product: { brand: string; model: string; category: string } } | null;
  spares: { id: string; qty: number; unitPrice: string; chargeable: boolean; sparePart: { name: string } }[];
  charges: { id: string; type: string; description: string | null; amount: string }[];
  totals: { total: number; paid: number; balance: number };
}
interface Visit { id: string; checkInAt: string; checkOutAt: string | null }
interface Attachment { id: string; kind: string; mimeType: string }
interface Spare { id: string; name: string; partNo: string; unitPrice: string; stockQty: number }

async function position() {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') throw new Error('Location permission is needed to check in');
  const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { lat: p.coords.latitude, lng: p.coords.longitude };
}

export default function Job() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [t, setT] = useState<Ticket | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [photos, setPhotos] = useState<Attachment[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [modal, setModal] = useState<'' | 'spare' | 'charge' | 'hold'>('');
  const [spares, setSpares] = useState<Spare[]>([]);
  const [spareSearch, setSpareSearch] = useState('');
  const [chargeAmount, setChargeAmount] = useState('');
  const [chargeNote, setChargeNote] = useState('');
  const [holdReason, setHoldReason] = useState('');

  const load = useCallback(async () => {
    try {
      const [ticket, v, a] = await Promise.all([
        api<Ticket>(`/tickets/${id}`),
        api<Visit[]>(`/tickets/${id}/visits`),
        api<Attachment[]>(`/tickets/${id}/attachments`),
      ]);
      setT(ticket);
      setVisits(v);
      setPhotos(a.filter((x) => x.mimeType.startsWith('image/')));
      setToken(await accessToken());
    } catch (e) {
      Alert.alert('Could not load job', (e as Error).message);
    }
  }, [id]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
      await load();
    } catch (e) {
      Alert.alert('Not done', (e as Error).message);
    } finally {
      setBusy('');
    }
  };

  const queued = (r: { sent: boolean }) => {
    if (!r.sent) Alert.alert('Saved offline', 'No network. This update will be sent automatically when you are back online.');
  };

  if (!t) return <View style={s.screen}><Text style={[s.muted, { margin: 16 }]}>Loading…</Text></View>;

  const openVisit = visits.find((v) => !v.checkOutAt);
  const working = t.status === 'IN_PROGRESS' || t.status === 'ON_HOLD';
  const address = [t.customer.address, t.customer.city].filter(Boolean).join(', ');

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <Card>
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <Text style={s.h1}>{t.ticketNo}</Text>
            <Badge text={nice(t.status)} color={STATUS_COLOR[t.status] ?? C.muted} />
          </View>
          <Text style={s.muted}>{nice(t.priority)} priority · {nice(t.serviceType)}</Text>
          <Text style={[s.text, { marginTop: 8 }]}>{t.problem}</Text>
          {t.asset && <Text style={[s.muted, { marginTop: 4 }]}>{t.asset.product.category}: {t.asset.product.brand} {t.asset.product.model}{t.asset.serialNo ? ` · S/N ${t.asset.serialNo}` : ''}</Text>}
        </Card>

        <Card>
          <Text style={s.h2}>{t.customer.name}</Text>
          {!!address && <Text style={s.text}>{address}</Text>}
          <View style={s.row}>
            <Btn title="Call" outline onPress={() => Linking.openURL(`tel:${t.customer.mobile}`)} />
            {!!address && <Btn title="Navigate" outline onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`)} />}
          </View>
        </Card>

        <Card>
          <Text style={s.h2}>Work</Text>
          {visits.map((v) => (
            <Text key={v.id} style={s.muted}>
              On site {new Date(v.checkInAt).toLocaleTimeString()} {v.checkOutAt ? `– ${new Date(v.checkOutAt).toLocaleTimeString()}` : '(now)'}
            </Text>
          ))}
          <View style={[s.row, { flexWrap: 'wrap' }]}>
            {!openVisit && ['ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'].includes(t.status) && (
              <Btn title="Check in (I'm on site)" busy={busy === 'in'}
                onPress={() => act('in', async () => queued(await sendOrQueue(`/tickets/${id}/visits/check-in`, 'POST', await position(), `Check-in ${t.ticketNo}`)))} />
            )}
            {openVisit && (
              <Btn title="Check out" outline busy={busy === 'out'}
                onPress={() => act('out', async () => queued(await sendOrQueue(`/tickets/${id}/visits/check-out`, 'POST', await position(), `Check-out ${t.ticketNo}`)))} />
            )}
            {t.status === 'ASSIGNED' && (
              <Btn title="Start work" color={C.warning} busy={busy === 'start'}
                onPress={() => act('start', async () => queued(await sendOrQueue(`/tickets/${id}/status`, 'PATCH', { status: 'IN_PROGRESS', remarks: 'Work started' }, `Start ${t.ticketNo}`)))} />
            )}
            {t.status === 'IN_PROGRESS' && <Btn title="Put on hold" outline color={C.warning} onPress={() => setModal('hold')} />}
            {t.status === 'ON_HOLD' && (
              <Btn title="Resume work" color={C.warning} busy={busy === 'resume'}
                onPress={() => act('resume', async () => queued(await sendOrQueue(`/tickets/${id}/status`, 'PATCH', { status: 'IN_PROGRESS', remarks: 'Work resumed' }, `Resume ${t.ticketNo}`)))} />
            )}
          </View>
        </Card>

        <Card>
          <Text style={s.h2}>Spares & charges</Text>
          {t.spares.map((sp) => (
            <View key={sp.id} style={[s.row, { justifyContent: 'space-between', marginBottom: 4 }]}>
              <Text style={[s.text, { flex: 1 }]}>{sp.qty} × {sp.sparePart.name}{sp.chargeable ? '' : ' (free)'}</Text>
              {working && <Text style={{ color: C.danger }} onPress={() => act('del', () => api(`/tickets/${id}/spares/${sp.id}`, { method: 'DELETE' }))}>Remove</Text>}
            </View>
          ))}
          {t.charges.map((ch) => (
            <View key={ch.id} style={[s.row, { justifyContent: 'space-between', marginBottom: 4 }]}>
              <Text style={[s.text, { flex: 1 }]}>{nice(ch.type)}{ch.description ? ` – ${ch.description}` : ''}: {money(ch.amount)}</Text>
              {working && <Text style={{ color: C.danger }} onPress={() => act('del', () => api(`/tickets/${id}/charges/${ch.id}`, { method: 'DELETE' }))}>Remove</Text>}
            </View>
          ))}
          <Text style={[s.text, { fontWeight: '700', marginTop: 6 }]}>Total incl. GST: {money(t.totals.total)}</Text>
          {working && (
            <View style={s.row}>
              <Btn title="Add spare" outline onPress={async () => { setModal('spare'); setSpares(await api<Spare[]>('/spare-parts')); }} />
              <Btn title="Add charge" outline onPress={() => setModal('charge')} />
            </View>
          )}
        </Card>

        <Card>
          <Text style={s.h2}>Photos</Text>
          <ScrollView horizontal>
            {photos.map((p) => (
              <Image key={p.id} source={{ uri: `${API_URL}/files/${p.id}`, headers: { Authorization: `Bearer ${token}` } }}
                style={{ width: 110, height: 90, borderRadius: 8, marginRight: 8, backgroundColor: C.border }} />
            ))}
          </ScrollView>
          <Btn title="Take photo" outline busy={busy === 'photo'} onPress={() => act('photo', async () => {
            const perm = await ImagePicker.requestCameraPermissionsAsync();
            if (!perm.granted) throw new Error('Camera permission is needed');
            const r = await ImagePicker.launchCameraAsync({ quality: 0.6 });
            if (r.canceled) return;
            const asset = r.assets[0];
            const form = new FormData();
            form.append('kind', 'PHOTO');
            form.append('file', { uri: asset.uri, name: asset.fileName ?? 'photo.jpg', type: asset.mimeType ?? 'image/jpeg' } as unknown as Blob);
            await api(`/tickets/${id}/attachments`, { method: 'POST', form });
          })} />
        </Card>

        {t.status === 'IN_PROGRESS' && (
          <View style={{ marginHorizontal: 12, marginTop: 12 }}>
            <Btn title="Close call" color={C.success} onPress={() => router.push(`/close/${id}`)} />
          </View>
        )}
      </ScrollView>

      {/* add spare */}
      <Modal visible={modal === 'spare'} animationType="slide" onRequestClose={() => setModal('')}>
        <View style={[s.screen, { paddingTop: 48 }]}>
          <View style={{ paddingHorizontal: 12 }}>
            <Field label="Search spare" value={spareSearch} onChangeText={setSpareSearch} />
          </View>
          <FlatList
            data={spares.filter((x) => `${x.name} ${x.partNo}`.toLowerCase().includes(spareSearch.toLowerCase()))}
            keyExtractor={(x) => x.id}
            renderItem={({ item }) => (
              <Pressable
                disabled={item.stockQty <= 0}
                style={[s.card, item.stockQty <= 0 && { opacity: 0.4 }]}
                onPress={() => { setModal(''); void act('spare', () => api(`/tickets/${id}/spares`, { method: 'POST', body: { sparePartId: item.id, qty: 1 } })); }}
              >
                <Text style={s.text}>{item.name}</Text>
                <Text style={s.muted}>{item.partNo} · {money(item.unitPrice)} · stock {item.stockQty}</Text>
              </Pressable>
            )}
          />
          <View style={{ padding: 12 }}><Btn title="Cancel" outline onPress={() => setModal('')} /></View>
        </View>
      </Modal>

      {/* add charge */}
      <Modal visible={modal === 'charge'} transparent animationType="fade" onRequestClose={() => setModal('')}>
        <View style={{ flex: 1, backgroundColor: '#0006', justifyContent: 'center' }}>
          <Card>
            <Text style={s.h2}>Service charge (before GST)</Text>
            <Field label="Amount (₹)" value={chargeAmount} onChangeText={setChargeAmount} keyboardType="decimal-pad" />
            <Field label="Description" value={chargeNote} onChangeText={setChargeNote} />
            <View style={s.row}>
              <Btn title="Cancel" outline onPress={() => setModal('')} />
              <Btn title="Add" disabled={!chargeAmount || !(Number(chargeAmount) >= 0)} onPress={() => {
                setModal('');
                void act('charge', async () => queued(await sendOrQueue(`/tickets/${id}/charges`, 'POST',
                  { type: 'LABOUR', amount: Number(chargeAmount), description: chargeNote || undefined }, `Charge on ${t.ticketNo}`)));
                setChargeAmount(''); setChargeNote('');
              }} />
            </View>
          </Card>
        </View>
      </Modal>

      {/* hold */}
      <Modal visible={modal === 'hold'} transparent animationType="fade" onRequestClose={() => setModal('')}>
        <View style={{ flex: 1, backgroundColor: '#0006', justifyContent: 'center' }}>
          <Card>
            <Text style={s.h2}>Why on hold?</Text>
            <TextInput style={s.input} value={holdReason} onChangeText={setHoldReason} placeholder="e.g. waiting for motherboard" />
            <View style={s.row}>
              <Btn title="Cancel" outline onPress={() => setModal('')} />
              <Btn title="Put on hold" color={C.warning} disabled={!holdReason.trim()} onPress={() => {
                setModal('');
                void act('hold', async () => queued(await sendOrQueue(`/tickets/${id}/status`, 'PATCH', { status: 'ON_HOLD', remarks: holdReason }, `Hold ${t.ticketNo}`)));
                setHoldReason('');
              }} />
            </View>
          </Card>
        </View>
      </Modal>
    </View>
  );
}
