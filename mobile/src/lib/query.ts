// What a screen shows from the server. The last answer is kept while the app is open, so going
// back to a screen shows it at once and refreshes it quietly; a change made in one place refreshes
// every open screen that shows the same thing (touch).
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { api } from './api';

type Entry = { data: any; error: unknown; loading: boolean; refreshing: boolean; at: number };
const FIRST: Entry = { data: null, error: null, loading: true, refreshing: false, at: 0 };
const IDLE: Entry = { data: null, error: null, loading: false, refreshing: false, at: 0 };
const store = new Map<string, Entry>();
const watchers = new Map<string, Set<() => void>>();
const running = new Map<string, Promise<void>>();
let era = 0;

function patch(path: string, p: Partial<Entry>) {
  store.set(path, { ...(store.get(path) || FIRST), ...p });
  watchers.get(path)?.forEach((f) => f());
}

function load(path: string, pull = false): Promise<void> {
  const now = running.get(path);
  if (now && !pull) return now;
  const mine = era;
  if (pull) patch(path, { refreshing: true });
  else if (!store.get(path)?.data) patch(path, { loading: true });
  let job: Promise<void> | null = null;
  job = (async () => {
    await null;   // so that `job` is set when the answer is already here
    try {
      const data = await api(path);
      if (mine === era) patch(path, { data, error: null, loading: false, refreshing: false, at: Date.now() });
    } catch (error) {
      if (mine === era) patch(path, { error, loading: false, refreshing: false });
    } finally {
      if (running.get(path) === job) running.delete(path);
    }
  })();
  running.set(path, job);
  return job;
}

// Something changed on the server: every answer that starts with one of these is asked for again
export function touch(...prefixes: string[]) {
  for (const [path, e] of [...store]) {
    if (!prefixes.some((p) => path.startsWith(p))) continue;
    store.set(path, { ...e, at: 0 });
    running.delete(path);
    if (watchers.get(path)?.size) load(path);
  }
}
// Signing out: nothing of the last person stays in memory
export function forgetAll() {
  era++;
  running.clear();
  store.clear();
  watchers.forEach((s) => s.forEach((f) => f()));
}
export const peek = <T = any>(path: string): T | null => (store.get(path)?.data as T) ?? null;
export const keep = (path: string, data: unknown) => patch(path, { data, error: null, loading: false, refreshing: false, at: Date.now() });

export type Query<T> = { data: T | null; error: unknown; loading: boolean; refreshing: boolean; refresh: () => Promise<void>; reload: () => Promise<void>; set: (d: T) => void };

// path null: nothing to load yet. fresh: seconds an answer is shown without asking again.
// every: seconds between quiet refreshes while the screen is open.
export function useQuery<T = any>(path: string | null, { fresh = 20, every = 0 }: { fresh?: number; every?: number } = {}): Query<T> {
  const subscribe = useCallback((f: () => void) => {
    if (!path) return () => {};
    const s = watchers.get(path) || new Set();
    s.add(f);
    watchers.set(path, s);
    return () => { s.delete(f); };
  }, [path]);
  const read = () => (path ? store.get(path) || FIRST : IDLE);
  const e = useSyncExternalStore(subscribe, read, read);

  useFocusEffect(useCallback(() => {
    if (!path) return undefined;
    const have = store.get(path);
    if (!have || !have.at || Date.now() - have.at > fresh * 1000) load(path);
    if (!every) return undefined;
    const t = setInterval(() => { load(path); }, every * 1000);
    return () => clearInterval(t);
  }, [path, fresh, every]));

  return useMemo(() => ({
    data: e.data as T | null, error: e.error, loading: e.loading, refreshing: e.refreshing,
    refresh: () => (path ? load(path, true) : Promise.resolve()),
    reload: () => (path ? load(path) : Promise.resolve()),
    set: (d: T) => { if (path) keep(path, d); },
  }), [e, path]);
}
