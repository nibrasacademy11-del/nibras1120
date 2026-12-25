// Talks to the same server as the website and the portal (/api/v2, /api/auth), signed in with
// "Authorization: Bearer <token>" instead of a cookie.
import Constants from 'expo-constants';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

const extra = (Constants.expoConfig?.extra ?? {}) as { apiUrl?: string };
export const API_URL = String(process.env.EXPO_PUBLIC_API_URL || extra.apiUrl || 'https://www.nibras-ac.com').replace(/\/$/, '');

let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setToken(value: string | null) { token = value; }
export function hasToken() { return !!token; }
export function setUnauthorizedHandler(fn: (() => void) | null) { onUnauthorized = fn; }
export const authHeader = (): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {});

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: any;
  constructor(message: string, status: number, code?: string, data?: any) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

// Server messages come as "عربي / English": the part for the app's language
export function pickMessage(message: string, lang: 'ar' | 'en' = 'ar'): string {
  // "field / field: reason / reason": the field and its reason, in one language
  const f = String(message || '').match(/^([^:]+?) \/ ([^:]+?): (.+?) \/ (.+)$/s);
  if (f) return lang === 'ar' ? `${f[1]}: ${f[3]}` : `${f[2]}: ${f[4]}`;
  const parts = String(message || '').split(' / ');
  if (parts.length < 2) return message;
  return lang === 'ar' ? parts[0] : parts.slice(1).join(' / ');
}
export const errorText = (e: unknown, lang: 'ar' | 'en' = 'ar') =>
  lang === 'ar' && (e as Error)?.message === 'Not found.' ? 'مش موجودة، أو مش متاحة لحسابك.' : pickMessage((e as Error)?.message || (lang === 'ar' ? 'حصلت مشكلة، حاول تاني.' : 'Something went wrong. Try again.'), lang);

type Options = { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; signal?: AbortSignal; auth?: boolean };

async function send<T>(path: string, init: RequestInit, auth: boolean): Promise<T> {
  let res: Response;
  try {
    // The session travels in the header only: no cookies are kept or sent
    res = await fetch(API_URL + path, { ...init, credentials: 'omit' });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    throw new ApiError('لا يوجد اتصال بالإنترنت. / No internet connection.', 0, 'OFFLINE');
  }
  let data: any = null;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok) {
    if (res.status === 401 && auth && token && onUnauthorized) onUnauthorized();
    throw new ApiError(data?.message || `Error ${res.status}`, res.status, data?.code, data);
  }
  return data as T;
}

export function api<T = any>(path: string, { method = 'GET', body, signal, auth = true }: Options = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', ...(auth ? authHeader() : {}) };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return send<T>(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, signal }, auth);
}

// A picture or a document from the phone, with the form's other fields
export type Picked = { uri: string; name: string; mime: string; size?: number };
export async function upload<T = any>(path: string, f: Picked, fields: Record<string, string | undefined> = {}, name = 'file', auth = true): Promise<T> {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) form.append(k, v);
  if (Platform.OS === 'web') form.append(name, await (await fetch(f.uri)).blob(), f.name);
  else {
    // The part's name goes out percent-encoded, so an Arabic file name is sent as a plain one
    const ext = (/\.[a-z0-9]{2,5}$/i.exec(f.name) || [f.mime === 'application/pdf' ? '.pdf' : f.mime.includes('word') ? '.docx' : '.jpg'])[0];
    const file = new File(f.uri);
    form.append(name, { name: `nibras-${Date.now()}${ext}`, type: f.mime, bytes: () => file.bytes() } as any);
  }
  return send<T>(path, { method: 'POST', headers: { Accept: 'application/json', ...(auth ? authHeader() : {}) }, body: form }, auth);
}

// A picture kept on the site: "/api/media/…" or a full address
export const mediaUrl = (src?: string | null) => (!src ? '' : /^https?:/.test(src) ? src : `${API_URL}${src.startsWith('/') ? '' : '/'}${src}`);
