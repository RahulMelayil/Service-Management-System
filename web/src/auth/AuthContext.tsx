import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Navigate } from 'react-router';
import { api, clearSession, saveSession, storedUser, updateStoredUser } from '../api/client';
import type { Role, SessionUser } from '../api/types';

interface AuthState {
  user: SessionUser | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  hasRole: (...roles: Role[]) => boolean;
  /** True if the person's role has any one of these modules (the Super admin has them all). */
  hasModule: (...modules: string[]) => boolean;
  setSession: (data: { accessToken: string; refreshToken: string; user: SessionUser }) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(storedUser);

  const login = async (username: string, password: string) => {
    const { data } = await api.post('/auth/login', { username, password });
    saveSession(data);
    setUser(data.user);
  };

  const logout = () => {
    clearSession();
    setUser(null);
  };

  const setSession = (data: { accessToken: string; refreshToken: string; user: SessionUser }) => {
    saveSession(data);
    setUser(data.user);
  };

  // Pick up changes the admin makes to this role's rights without needing a fresh login.
  const signedIn = !!user;
  useEffect(() => {
    if (!signedIn) return;
    const refresh = () =>
      api.get<SessionUser>('/auth/me')
        .then((r) => setUser((u) => {
          if (!u) return u;
          const next = { ...u, ...r.data };
          updateStoredUser(next);
          return JSON.stringify(next) === JSON.stringify(u) ? u : next;
        }))
        .catch(() => undefined);
    void refresh();
    const t = setInterval(refresh, 120_000);
    return () => clearInterval(t);
  }, [signedIn]);

  const hasRole = (...roles: Role[]) => !!user && (user.role === 'SUPER_ADMIN' || roles.includes(user.role));
  const hasModule = (...modules: string[]) => !!user && (user.role === 'SUPER_ADMIN' || modules.some((m) => user.modules?.includes(m)));

  return <AuthContext.Provider value={{ user, login, logout, hasRole, hasModule, setSession }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/** Keeps signed-out people out, and (with `module`) anyone whose role has not been given that part of the system. */
export function RequireAuth({ roles, module, children }: { roles?: Role[]; module?: string | string[]; children: ReactNode }) {
  const { user, hasRole, hasModule } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !hasRole(...roles)) return <Navigate to="/" replace />;
  if (module && !hasModule(...(Array.isArray(module) ? module : [module]))) return <Navigate to="/" replace />;
  return <>{children}</>;
}
