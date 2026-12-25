// Small things kept on this phone only: the look, saved programs, the cart, a lecture's notes.
// One JSON file in the app's own folder (localStorage on the web build). Nothing private goes
// here: the session token stays in the phone's secure store (storage.ts).
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

const web = Platform.OS === 'web';
let all: Record<string, unknown> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

const file = () => new File(Paths.document, 'nibras.json');

function load(): Record<string, unknown> {
  if (all) return all;
  try {
    const raw = web ? globalThis.localStorage?.getItem('nibras') : (file().exists ? file().textSync() : null);
    all = raw ? JSON.parse(raw) : {};
  } catch {
    all = {};
  }
  return all as Record<string, unknown>;
}

function save() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    try {
      const text = JSON.stringify(all || {});
      if (web) globalThis.localStorage?.setItem('nibras', text);
      else { const f = file(); if (!f.exists) f.create(); f.writeSync(text); }
    } catch { /* no room, or a private window: it lives until the app closes */ }
  }, 60);
}

export function readJson<T>(key: string, fallback: T): T {
  const v = load()[key];
  return v === undefined || v === null ? fallback : (v as T);
}

export function writeJson(key: string, value: unknown) {
  const a = load();
  if (value === undefined || value === null) delete a[key]; else a[key] = value;
  save();
}

export function wipe(keys: string[]) {
  const a = load();
  for (const k of keys) delete a[k];
  save();
}

// A larger text kept apart (the programs' list), so the small file above stays small
export function readText(name: string): string | null {
  try {
    if (web) return globalThis.localStorage?.getItem('nibras_' + name) ?? null;
    const f = new File(Paths.cache, `nibras-${name}.json`);
    return f.exists ? f.textSync() : null;
  } catch { return null; }
}
export function writeText(name: string, text: string) {
  try {
    if (web) { globalThis.localStorage?.setItem('nibras_' + name, text); return; }
    const f = new File(Paths.cache, `nibras-${name}.json`);
    if (!f.exists) f.create();
    f.writeSync(text);
  } catch { /* kept in memory only */ }
}
