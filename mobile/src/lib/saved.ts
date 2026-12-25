// What a visitor keeps on this phone: saved programs, the cart, and notes on a lecture.
import { useSyncExternalStore } from 'react';
import { readJson, writeJson } from './kv';

function cell<T>(key: string, first: T) {
  let v: T | null = null;
  const ears = new Set<() => void>();
  const get = (): T => { if (v === null) v = readJson<T>(key, first); return v; };
  const set = (next: T) => { v = next; writeJson(key, next); ears.forEach((f) => f()); };
  const sub = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };
  return { get, set, use: () => useSyncExternalStore(sub, get, get) };
}

const favs = cell<string[]>('fav', []);
export const useFavs = () => favs.use();
export const toggleFav = (id: string) => { const a = favs.get(), had = a.includes(id); favs.set(had ? a.filter((x) => x !== id) : [id, ...a]); return !had; };

export type CartItem = { id: string; pdf: boolean };
const cart = cell<CartItem[]>('cart', []);
export const useCart = () => cart.use();
export const inCart = (id: string) => cart.get().find((x) => x.id === id);
export const putInCart = (id: string, pdf = false) => cart.set([...cart.get().filter((x) => x.id !== id), { id, pdf }]);
export const dropFromCart = (id: string) => cart.set(cart.get().filter((x) => x.id !== id));
export const emptyCart = () => cart.set([]);

const notes = cell<Record<string, string>>('lecture_notes', {});
export const useLectureNote = (id: string): [string, (v: string) => void] => {
  const all = notes.use();
  return [all[id] || '', (v) => { const n = { ...notes.get() }; if (v.trim()) n[id] = v; else delete n[id]; notes.set(n); }];
};

const found = cell<string[]>('searches', []);
export const useSearches = () => found.use();
export const keepSearch = (q: string) => { const t = q.trim(); if (t.length > 1) found.set([t, ...found.get().filter((x) => x !== t)].slice(0, 6)); };
export const clearSearches = () => found.set([]);

const remind = cell<boolean>('remind', true);
export const useRemindCell = (): [boolean, (v: boolean) => void] => [remind.use(), remind.set];
// Kinds of alerts this phone does not want
const off = cell<string[]>('alerts_off', []);
export const useOff = (): [string[], (v: string[]) => void] => [off.use(), off.set];
// Everything a visitor kept on this phone, forgotten together
export function forgetSaved() { favs.set([]); cart.set([]); notes.set({}); found.set([]); }
