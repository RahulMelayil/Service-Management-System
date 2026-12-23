import { useEffect } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { AuthProvider, useAuth } from '../src/auth';
import { startAutoFlush } from '../src/offline';
import { C } from '../src/ui';

function Gate() {
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    const onLogin = segments[0] === 'login';
    if (!user && !onLogin) router.replace('/login');
    if (user && onLogin) router.replace('/');
  }, [user, loading, segments, router]);

  useEffect(() => {
    const unsubscribe = startAutoFlush((r) => {
      if (r.sent > 0) Alert.alert('Back online', `${r.sent} pending update(s) were sent.`);
      if (r.failed.length > 0) Alert.alert('Some updates were rejected', r.failed.join('\n'));
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
      const link = resp.notification.request.content.data?.link as string | undefined;
      const m = link?.match(/^\/tickets\/([0-9a-f-]{36})$/);
      if (m) router.push(`/job/${m[1]}`);
    });
    return () => sub.remove();
  }, [router]);

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={C.primary} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: C.primary }, headerTintColor: '#fff', headerTitleStyle: { fontWeight: '700' } }}>
      <Stack.Screen name="login" options={{ headerShown: false }} />
      <Stack.Screen name="index" options={{ title: 'My jobs' }} />
      <Stack.Screen name="job/[id]" options={{ title: 'Job' }} />
      <Stack.Screen name="close/[id]" options={{ title: 'Close call' }} />
      <Stack.Screen name="travel" options={{ title: 'Travel today' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}
