import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type { SessionUser } from './types';

export const API_URL: string = import.meta.env.VITE_API_URL ?? 'https://service-management-api-lxbp.onrender.com/api/v1';

export const api = axios.create({ baseURL: API_URL });

interface Session {
  accessToken: string;
  refreshToken: string;
  user: SessionUser;
}

export function saveSession(s: Session) {
  localStorage.setItem('accessToken', s.accessToken);
  localStorage.setItem('refreshToken', s.refreshToken);
  localStorage.setItem('user', JSON.stringify(s.user));
}

/** Keep the stored user in step with what the server says (e.g. after the admin changes the role's rights). */
export function updateStoredUser(u: SessionUser) {
  localStorage.setItem('user', JSON.stringify(u));
}

export function clearSession() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('user');
}

export function storedUser(): SessionUser | null {
  const raw = localStorage.getItem('user');
  return raw ? (JSON.parse(raw) as SessionUser) : null;
}

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem('accessToken');
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

let refreshing: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem('refreshToken');
  if (!refreshToken) return null;
  try {
    const { data } = await axios.post<Session>(`${API_URL}/auth/refresh`, { refreshToken });
    saveSession(data);
    return data.accessToken;
  } catch {
    clearSession();
    return null;
  }
}

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const original = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;

    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !original.url?.startsWith('/auth/')
    ) {
      original._retry = true;

      refreshing ??= refreshAccessToken().finally(() => {
        refreshing = null;
      });

      const token = await refreshing;

      if (token) {
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      }

      // Clear the session and redirect using HashRouter.
      clearSession();

      const here = window.location.hash.slice(1);

      if (here !== '/login' && here !== '/customer') {
        window.location.hash = here.startsWith('/customer')
          ? '/customer'
          : '/login';
      }
    }

    return Promise.reject(error);
  },
);

export function errorMessage(e: unknown): string {
  if (axios.isAxiosError(e)) {
    const m = (e.response?.data as { message?: string | string[] } | undefined)?.message;
    if (Array.isArray(m)) return m.join(', ');
    return m ?? e.message;
  }
  return e instanceof Error ? e.message : String(e);
}

/** Downloads a file (Excel/PDF) from an authenticated endpoint. */
export async function downloadFile(url: string, filename: string) {
  const res = await api.get(url, { responseType: 'blob' });
  const href = URL.createObjectURL(res.data as Blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(href);
}
