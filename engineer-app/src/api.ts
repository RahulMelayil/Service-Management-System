import * as SecureStore from 'expo-secure-store';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface SessionUser {
  id: string;
  name: string;
  role: string;
  mobile: string;
}

interface Session {
  accessToken: string;
  refreshToken: string;
  user: SessionUser;
}

let onSessionExpired: (() => void) | null = null;
export const setOnSessionExpired = (fn: () => void) => {
  onSessionExpired = fn;
};

export async function saveSession(s: Session) {
  await SecureStore.setItemAsync('accessToken', s.accessToken);
  await SecureStore.setItemAsync('refreshToken', s.refreshToken);
  await SecureStore.setItemAsync('user', JSON.stringify(s.user));
}

export async function clearSession() {
  await SecureStore.deleteItemAsync('accessToken');
  await SecureStore.deleteItemAsync('refreshToken');
  await SecureStore.deleteItemAsync('user');
}

export async function storedUser(): Promise<SessionUser | null> {
  const raw = await SecureStore.getItemAsync('user');
  return raw ? (JSON.parse(raw) as SessionUser) : null;
}

export async function accessToken() {
  return SecureStore.getItemAsync('accessToken');
}

let refreshing: Promise<boolean> | null = null;

async function refresh(): Promise<boolean> {
  const refreshToken = await SecureStore.getItemAsync('refreshToken');
  if (!refreshToken) return false;
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return false;
    await saveSession((await res.json()) as Session);
    return true;
  } catch {
    return false;
  }
}

interface Options {
  method?: string;
  body?: unknown;
  form?: FormData;
}

export async function api<T = unknown>(path: string, opts: Options = {}, retry = true): Promise<T> {
  const token = await accessToken();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  let body: FormData | string | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }

  const res = await fetch(`${API_URL}${path}`, { method: opts.method ?? (body ? 'POST' : 'GET'), headers, body });

  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    refreshing ??= refresh().finally(() => {
      refreshing = null;
    });
    if (await refreshing) return api<T>(path, opts, false);
    onSessionExpired?.();
    throw new ApiError(401, 'Session expired, please log in again');
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const m = data?.message;
    throw new ApiError(res.status, Array.isArray(m) ? m.join(', ') : (m ?? `Request failed (${res.status})`));
  }
  return data as T;
}

export const money = (v: number | string | null | undefined) =>
  `₹${Number(v ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const nice = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
