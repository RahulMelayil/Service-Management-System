import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, clearSession, saveSession, setOnSessionExpired, storedUser, type SessionUser } from './api';

interface AuthState {
  user: SessionUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (data: { name: string; mobile: string; email?: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    storedUser().then((u) => {
      setUser(u);
      setLoading(false);
    });
    setOnSessionExpired(() => {
      void clearSession();
      setUser(null);
    });
  }, []);

  type Session = { accessToken: string; refreshToken: string; user: SessionUser };

  const login = async (username: string, password: string) => {
    const s = await api<Session>('/auth/login', { method: 'POST', body: { username, password } });
    await saveSession(s);
    setUser(s.user);
  };

  const register = async (data: { name: string; mobile: string; email?: string; password: string }) => {
    const s = await api<Session>('/auth/register', { method: 'POST', body: data });
    await saveSession(s);
    setUser(s.user);
  };

  const logout = async () => {
    await clearSession();
    setUser(null);
  };

  return <Ctx.Provider value={{ user, loading, login, register, logout }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}
