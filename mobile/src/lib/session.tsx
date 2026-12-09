// Who is signed in. The token lives in the phone's secure store; the account (role, permissions)
// is read from the server on every start, so a changed role or a disabled account takes effect at once.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, setToken, setUnauthorizedHandler } from './api';
import { getItem, removeItem, setItem } from './storage';

const KEY = 'nibras_session';

export type Me = {
  user: {
    id: string;
    name: string;
    email: string;
    phone?: string;
    role: string;
    roleLabel?: { ar: string; en: string };
    isStaff: boolean;
    isPrimaryOwner?: boolean;
  };
  grants: Record<string, string>;
  security?: { mustChangePassword?: boolean };
};

type Ctx = {
  me: Me | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  can: (permission: string) => boolean;
};

const SessionContext = createContext<Ctx | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [isLoading, setLoading] = useState(true);

  const clear = useCallback(async () => {
    setToken(null);
    setMe(null);
    await removeItem(KEY);
  }, []);

  const refresh = useCallback(async () => {
    setMe(await api<Me>('/api/v2/me'));
  }, []);

  // On start: a kept token is checked with the server before showing anything private
  useEffect(() => {
    setUnauthorizedHandler(() => { clear(); });
    (async () => {
      const saved = await getItem(KEY);
      if (saved) {
        setToken(saved);
        try {
          await refresh();
        } catch (e: any) {
          // Offline: keep the token and let the screens show their own "no connection" state
          if (e?.status === 401 || e?.status === 403) await clear();
        }
      }
      setLoading(false);
    })();
    return () => setUnauthorizedHandler(null);
  }, [clear, refresh]);

  const signIn = useCallback(async (email: string, password: string) => {
    const r = await api<{ token: string }>('/api/auth/app/login', { method: 'POST', body: { email: email.trim(), password }, auth: false });
    setToken(r.token);
    await setItem(KEY, r.token);
    try {
      await refresh();
    } catch (e) {
      await clear();
      throw e;
    }
  }, [refresh, clear]);

  const signOut = useCallback(async () => {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* signed out here anyway */ }
    await clear();
  }, [clear]);

  const value = useMemo<Ctx>(() => ({
    me,
    isLoading,
    signIn,
    signOut,
    refresh,
    can: (p) => !!me?.grants?.[p],
  }), [me, isLoading, signIn, signOut, refresh]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Ctx {
  const c = useContext(SessionContext);
  if (!c) throw new Error('useSession outside SessionProvider');
  return c;
}
