import { useEffect, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { api } from '../src/api';
import { Btn, C, Card, Field, s } from '../src/ui';

interface Asset { id: string; serialNo: string | null; customerBranchId?: string | null; product: { brand: string; model: string; category: string } }
interface Branch { id: string; name: string; city: string | null; isActive: boolean }
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;

export default function NewRequest() {
  const router = useRouter();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState<string | null>(null);
  const [assetId, setAssetId] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]>('MEDIUM');
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Asset[]>('/me/assets').then(setAssets).catch(() => setAssets([]));
    api<Branch[]>('/me/branches').then((b) => setBranches(b.filter((x) => x.isActive))).catch(() => setBranches([]));
  }, []);

  // with a branch chosen, offer that branch's products (and products not tied to a branch)
  const shownAssets = branchId ? assets.filter((a) => !a.customerBranchId || a.customerBranchId === branchId) : assets;

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ quality: 0.6 });
    if (!r.canceled) setPhoto(r.assets[0]);
  };

  const submit = async () => {
    setBusy(true);
    try {
      const t = await api<{ id: string; ticketNo: string }>('/tickets', {
        method: 'POST',
        body: { problem, priority, assetId: assetId ?? undefined, customerBranchId: branchId ?? undefined },
      });
      if (photo) {
        const form = new FormData();
        form.append('kind', 'PHOTO');
        form.append('file', { uri: photo.uri, name: photo.fileName ?? 'photo.jpg', type: photo.mimeType ?? 'image/jpeg' } as unknown as Blob);
        await api(`/tickets/${t.id}/attachments`, { method: 'POST', form }).catch(() => undefined);
      }
      Alert.alert('Request registered', `Your request number is ${t.ticketNo}. We will assign an engineer shortly.`);
      router.replace(`/request/${t.id}`);
    } catch (e) {
      Alert.alert('Could not submit', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const chip = (selected: boolean) => ({
    paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: C.primary,
    backgroundColor: selected ? C.primary : 'transparent', marginRight: 8, marginBottom: 8,
  });

  return (
    <ScrollView style={s.screen} contentContainerStyle={{ paddingBottom: 32 }}>
      {branches.length > 0 && (
        <Card>
          <Text style={s.h2}>Which branch?</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {branches.map((b) => (
              <Pressable key={b.id} style={chip(branchId === b.id)} onPress={() => { setBranchId(b.id); setAssetId(null); }}>
                <Text style={{ color: branchId === b.id ? '#fff' : C.primary }}>{b.name}{b.city ? ` · ${b.city}` : ''}</Text>
              </Pressable>
            ))}
          </View>
        </Card>
      )}
      {shownAssets.length > 0 && (
        <Card>
          <Text style={s.h2}>Which product?</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {shownAssets.map((a) => (
              <Pressable key={a.id} style={chip(assetId === a.id)} onPress={() => setAssetId(assetId === a.id ? null : a.id)}>
                <Text style={{ color: assetId === a.id ? '#fff' : C.primary }}>{a.product.brand} {a.product.model}</Text>
              </Pressable>
            ))}
          </View>
        </Card>
      )}
      <Card>
        <Field label="Describe the problem" value={problem} onChangeText={setProblem} multiline />
        <Text style={s.label}>How urgent?</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {PRIORITIES.map((p) => (
            <Pressable key={p} style={chip(priority === p)} onPress={() => setPriority(p)}>
              <Text style={{ color: priority === p ? '#fff' : C.primary }}>{p.charAt(0) + p.slice(1).toLowerCase()}</Text>
            </Pressable>
          ))}
        </View>
      </Card>
      <Card>
        <Text style={s.h2}>Photo (optional)</Text>
        {photo && <Image source={{ uri: photo.uri }} style={{ width: '100%', height: 180, borderRadius: 8, marginBottom: 8 }} />}
        <Btn title={photo ? 'Change photo' : 'Add photo'} outline onPress={pick} />
      </Card>
      <View style={{ marginHorizontal: 12, marginTop: 12 }}>
        <Btn title="Submit request" busy={busy} disabled={problem.trim().length < 5 || (branches.length > 0 && !branchId)} onPress={submit} />
      </View>
    </ScrollView>
  );
}
