import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';

export const C = {
  primary: '#1f5fbf',
  success: '#2e7d32',
  warning: '#ed6c02',
  danger: '#c62828',
  text: '#1d1d1f',
  muted: '#6b7280',
  border: '#e5e7eb',
  bg: '#f5f6f8',
  card: '#ffffff',
};

export const STATUS_COLOR: Record<string, string> = {
  NEW: '#0288d1', ASSIGNED: C.primary, IN_PROGRESS: C.warning, ON_HOLD: '#7b1fa2', CLOSED: C.success, INVOICED: C.success, CANCELLED: C.muted,
};

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Btn({ title, onPress, color = C.primary, outline, disabled, busy }: {
  title: string; onPress: () => void; color?: string; outline?: boolean; disabled?: boolean; busy?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        s.btn,
        outline ? { borderColor: color, borderWidth: 1.5, backgroundColor: 'transparent' } : { backgroundColor: color },
        (disabled || pressed) && { opacity: 0.6 },
      ]}
    >
      {busy ? <ActivityIndicator color={outline ? color : '#fff'} /> : <Text style={[s.btnText, outline && { color }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={s.label}>{props.label}</Text>
      <TextInput placeholderTextColor={C.muted} {...props} style={[s.input, props.multiline && { minHeight: 80, textAlignVertical: 'top' }, props.style]} />
    </View>
  );
}

export function Badge({ text, color }: { text: string; color: string }) {
  return (
    <View style={[s.badge, { backgroundColor: color }]}>
      <Text style={s.badgeText}>{text}</Text>
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  card: { backgroundColor: C.card, borderRadius: 12, padding: 14, marginHorizontal: 12, marginTop: 12, borderWidth: 1, borderColor: C.border },
  h1: { fontSize: 20, fontWeight: '700', color: C.text },
  h2: { fontSize: 16, fontWeight: '700', color: C.text, marginBottom: 8 },
  text: { fontSize: 15, color: C.text },
  muted: { fontSize: 13, color: C.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btn: { borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', marginTop: 8, flexGrow: 1 },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  label: { fontSize: 13, color: C.muted, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: C.border, borderRadius: 10, padding: 12, fontSize: 15, backgroundColor: '#fff', color: C.text },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
});
