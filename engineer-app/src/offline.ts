import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { api, ApiError } from './api';

interface Pending {
  id: string;
  path: string;
  method: string;
  body?: unknown;
  label: string;
  createdAt: string;
}

const KEY = 'offline-queue-v1';

export async function pendingActions(): Promise<Pending[]> {
  return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]') as Pending[];
}

async function store(q: Pending[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(q));
}

/** Sends now when online. On no network, queues it and returns { sent: false }. Server errors are thrown. */
export async function sendOrQueue<T>(path: string, method: string, body: unknown, label: string): Promise<{ sent: boolean; data?: T }> {
  const net = await NetInfo.fetch();
  if (net.isConnected && net.isInternetReachable !== false) {
    try {
      return { sent: true, data: await api<T>(path, { method, body }) };
    } catch (e) {
      if (e instanceof ApiError) throw e; // the server said no: show the message
      // otherwise a network failure: fall through and queue
    }
  }
  const q = await pendingActions();
  q.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, path, method, body, label, createdAt: new Date().toISOString() });
  await store(q);
  return { sent: false };
}

let flushing = false;

export async function flush(): Promise<{ sent: number; failed: string[] }> {
  if (flushing) return { sent: 0, failed: [] };
  flushing = true;
  try {
    const q = await pendingActions();
    const remaining: Pending[] = [];
    const failed: string[] = [];
    let sent = 0;
    for (const item of q) {
      try {
        await api(item.path, { method: item.method, body: item.body });
        sent++;
      } catch (e) {
        if (e instanceof ApiError) failed.push(`${item.label}: ${e.message}`); // rejected: drop it and report
        else remaining.push(item); // still offline: keep
      }
    }
    await store(remaining);
    return { sent, failed };
  } finally {
    flushing = false;
  }
}

export function startAutoFlush(onResult: (r: { sent: number; failed: string[] }) => void) {
  return NetInfo.addEventListener((s) => {
    if (s.isConnected) void flush().then(onResult);
  });
}
