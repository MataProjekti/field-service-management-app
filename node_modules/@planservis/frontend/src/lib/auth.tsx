import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { api, getToken, setToken } from './api';
import type { AuthUser, Company } from './api';

interface AuthState {
  user: AuthUser | null;
  company: Company | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  setCompany: (company: Company) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [company, setCompanyState] = useState<Company | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setCompanyState(null);
      setLoading(false);
      return;
    }
    try {
      const data = await api<{ user: AuthUser; company: Company }>('/api/auth/me');
      setUser(data.user);
      setCompanyState(data.company);
    } catch {
      setToken(null);
      setUser(null);
      setCompanyState(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await api<{ token: string; user: AuthUser; company: Company }>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setToken(data.token);
    setUser(data.user);
    setCompanyState(data.company);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } catch {
      /* token may already be invalid */
    }
    setToken(null);
    setUser(null);
    setCompanyState(null);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      company,
      loading,
      login,
      logout,
      refresh,
      setCompany: (next) => setCompanyState(next),
    }),
    [user, company, loading, login, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth mora biti unutar AuthProvider.');
  return context;
}

export function homeForRole(role: string | null | undefined) {
  if (role === 'CLIENT') return '/portal';
  if (role === 'TECHNICIAN') return '/app/terenski';
  return '/app';
}
