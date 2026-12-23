import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, clearSession, saveSession, setOnSessionExpired, storedUser, type SessionUser } from './api';
import { registerForPush } from './push';

interface AuthState {
  user: SessionUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);
const ALLOWED_ROLES = ['ENGINEER', 'SERVICE_HEAD', 'SUPER_ADMIN'];

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    storedUser().then((u) => {
      setUser(u);
      setLoading(false);
      if (u) void registerForPush().catch(() => undefined);
    });
    setOnSessionExpired(() => {
      void clearSession();
      setUser(null);
    });
  }, []);

  const login = async (username: string, password: string) => {
    const s = await api<{ accessToken: string; refreshToken: string; user: SessionUser }>('/auth/login', {
      method: 'POST',
      body: { username, password },
    });
    if (!ALLOWED_ROLES.includes(s.user.role)) throw new Error('This app is for service engineers');
    await saveSession(s);
    setUser(s.user);
    void registerForPush().catch(() => undefined);
  };

  const logout = async () => {
    await clearSession();
    setUser(null);
  };

  return <Ctx.Provider value={{ user, loading, login, logout }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}
