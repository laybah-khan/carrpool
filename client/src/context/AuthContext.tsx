import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { get, post, tokenStore } from '../api/client';
import type { Rider } from '../types/models';

interface AuthCtx {
  rider: Rider | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (body: Record<string, unknown>) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [rider, setRider] = useState<Rider | null>(null);
  const [loading, setLoading] = useState(!!tokenStore.get());
  const qc = useQueryClient();

  const refresh = useCallback(async () => {
    try {
      setRider(await get<Rider>('/riders/me'));
    } catch {
      tokenStore.clear();
      setRider(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tokenStore.get()) void refresh();
    const onUnauthorized = () => { setRider(null); qc.clear(); };
    window.addEventListener('carrpool:unauthorized', onUnauthorized);
    return () => window.removeEventListener('carrpool:unauthorized', onUnauthorized);
  }, [refresh, qc]);

  const value = useMemo<AuthCtx>(() => ({
    rider,
    loading,
    refresh,
    async login(university_email, password) {
      const r = await post<{ token: string; rider: Rider }>('/auth/login', { university_email, password });
      tokenStore.set(r.token);
      setRider(r.rider);
    },
    async register(body) {
      const r = await post<{ token: string; rider: Rider }>('/auth/register', body);
      tokenStore.set(r.token);
      setRider(r.rider);
    },
    logout() {
      tokenStore.clear();
      setRider(null);
      qc.clear();
    },
  }), [rider, loading, refresh, qc]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}
