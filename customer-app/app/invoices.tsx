import { useEffect, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { api, money, nice } from '../src/api';
import { Badge, C, s } from '../src/ui';

interface Inv {
  id: string;
  invoiceNo: string;
  invoiceDate: string;
  total: string;
  amountPaid: string;
  status: string;
  ticket: { ticketNo: string } | null;
}

export default function Invoices() {
  const [items, setItems] = useState<Inv[]>([]);
  useEffect(() => { api<Inv[]>('/me/invoices').then(setItems).catch(() => setItems([])); }, []);

  return (
    <View style={s.screen}>
      <FlatList
        data={items}
        keyExtractor={(x) => x.id}
        ListEmptyComponent={<Text style={[s.muted, { textAlign: 'center', marginTop: 40 }]}>No invoices yet</Text>}
        renderItem={({ item }) => (
          <View style={s.card}>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
              <Text style={[s.h2, { marginBottom: 0 }]}>{item.invoiceNo}</Text>
              <Badge text={nice(item.status)} color={item.status === 'PAID' ? C.success : C.warning} />
            </View>
            <Text style={s.muted}>{new Date(item.invoiceDate).toLocaleDateString()}{item.ticket ? ` · Service ${item.ticket.ticketNo}` : ' · Purchase'}</Text>
            <Text style={s.text}>Total {money(item.total)} · Paid {money(item.amountPaid)}</Text>
          </View>
        )}
      />
    </View>
  );
}
