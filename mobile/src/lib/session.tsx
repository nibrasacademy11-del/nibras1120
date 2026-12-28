// Who is signed in. The token lives in the phone's secure store; the account (its position and
// permissions) is read from the server on every start, so a changed position or a disabled account
// takes effect at once. The fingerprint or face lock is this phone's own, over a signed-in account.
import * as LocalAuthentication from 'expo-local-authentication';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { api, setToken, setUnauthorizedHandler } from './api';
import { readJson, writeJson } from './kv';
import { startAlerts, stopAlerts } from './alerts';
import { forgetAll } from './query';
import { getItem, removeItem, setItem } from './storage';

const KEY = 'nibras_session', WHO = 'nibras_me';
const LOCK_AFTER = 3 * 60e3;   // minutes in the background before the phone's lock is asked again

export type Role = 'super_admin' | 'assistant' | 'team_manager' | 'team_leader' | 'customer_service' | 'employee' | 'student' | string;
export type Me = {
  user: { id: string; name: string; email: string; phone?: string; role: Role; roleLabel?: { ar: string; en: string }; isStaff: boolean; isPrimaryOwner?: boolean; deletion?: { requestedAt: string; dueAt: string } | null };
  grants: Record<string, string>;
  security?: { mustChangePassword?: boolean };
};

type Ctx = {
  me: Me | null;
  isLoading: boolean;
  locked: boolean;
  biometrics: boolean;          // the lock is on for this phone
  setBiometrics: (on: boolean) => Promise<boolean>;
  unlock: () => Promise<boolean>;
  signIn: (email: string, password: string) => Promise<Me>;
  signOut: () => Promise<void>;
  adopt: (token: string) => Promise<void>;   // a new password starts a new session
  refresh: () => Promise<Me | null>;
  can: (permission: string, scope?: 'own' | 'team' | 'all') => boolean;
};
const SessionCtx = createContext<Ctx | null>(null);
const LEVEL: Record<string, number> = { own: 1, team: 2, all: 3 };

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [isLoading, setLoading] = useState(true);
  const [biometrics, setBio] = useState(() => readJson('biometrics', false));
  const [locked, setLocked] = useState(false);
  const left = useRef(0);

  const clear = useCallback(async () => {
    await stopAlerts().catch(() => {});
    setToken(null);
    forgetAll();
    setMe(null);
    setLocked(false);
    await removeItem(KEY);
    await removeItem(WHO);
  }, []);

  const refresh = useCallback(async () => {
    const m = await api<Me>('/api/v2/me');
    setMe(m);
    setItem(WHO, JSON.stringify(m)).catch(() => {});
    return m;
  }, []);

  // On start: a kept token is checked with the server. With no connection the app opens with what
  // it knew last, and each screen shows its own "no connection".
  useEffect(() => {
    setUnauthorizedHandler(() => { clear(); });
    (async () => {
      const saved = await getItem(KEY);
      if (saved) {
        setToken(saved);
        if (readJson('biometrics', false)) setLocked(true);
        try {
          await refresh();
          startAlerts().catch(() => {});
        } catch (e: any) {
          if (e?.status === 401 || e?.status === 403) await clear();
          else {
            const last = await getItem(WHO);
            if (last) { try { setMe(JSON.parse(last)); } catch { /* start signed out */ } }
          }
        }
      }
      setLoading(false);
    })();
    return () => setUnauthorizedHandler(null);
  }, [clear, refresh]);

  // Coming back after a few minutes: ask for the fingerprint again, and re-read the permissions
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') left.current = Date.now();
      else if (st === 'active' && left.current) {
        const away = Date.now() - left.current;
        left.current = 0;
        if (away > LOCK_AFTER && me) {
          if (biometrics) setLocked(true);
          refresh().catch(() => {});
        }
      }
    });
    return () => sub.remove();
  }, [biometrics, me, refresh]);

  const signIn = useCallback(async (email: string, password: string) => {
    const r = await api<{ token: string }>('/api/auth/app/login', { method: 'POST', body: { email: email.trim(), password }, auth: false });
    setToken(r.token);
    await setItem(KEY, r.token);
    try {
      const m = await refresh();
      startAlerts(true).catch(() => {});
      return m;
    } catch (e) {
      await clear();
      throw e;
    }
  }, [refresh, clear]);

  const adopt = useCallback(async (token: string) => { setToken(token); await setItem(KEY, token); await refresh(); }, [refresh]);

  const signOut = useCallback(async () => {
    await stopAlerts().catch(() => {});
    try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* signed out here anyway */ }
    await clear();
  }, [clear]);

  const ask = useCallback(async () => {
    if (Platform.OS === 'web') return true;
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'ادخل على نبراس', cancelLabel: 'إلغاء' });
    return r.success;
  }, []);
  const unlock = useCallback(async () => { const ok = await ask(); if (ok) setLocked(false); return ok; }, [ask]);
  const setBiometrics = useCallback(async (on: boolean) => {
    if (on && Platform.OS !== 'web') {
      const ready = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
      if (!ready || !(await ask())) return false;
    }
    setBio(on);
    writeJson('biometrics', on);
    return true;
  }, [ask]);

  const value = useMemo<Ctx>(() => ({
    me, isLoading, locked, biometrics, setBiometrics, unlock, signIn, signOut, adopt, refresh,
    can: (p, scope = 'own') => (LEVEL[me?.grants?.[p] || ''] || 0) >= LEVEL[scope],
  }), [me, isLoading, locked, biometrics, setBiometrics, unlock, signIn, signOut, adopt, refresh]);

  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}

export function useSession(): Ctx {
  const c = useContext(SessionCtx);
  if (!c) throw new Error('useSession outside SessionProvider');
  return c;
}
