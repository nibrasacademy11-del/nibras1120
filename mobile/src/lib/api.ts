// Talks to the same server as the website and the portal (/api/v2, /api/auth), signed in with
// "Authorization: Bearer <token>" instead of a cookie.
import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as { apiUrl?: string };
export const API_URL = String(process.env.EXPO_PUBLIC_API_URL || extra.apiUrl || 'https://www.nibras-ac.com').replace(/\/$/, '');

let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setToken(value: string | null) { token = value; }
export function setUnauthorizedHandler(fn: (() => void) | null) { onUnauthorized = fn; }

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Server messages come as "عربي / English": the part for the app's language
export function pickMessage(message: string, lang: 'ar' | 'en'): string {
  const parts = String(message || '').split(' / ');
  if (parts.length < 2) return message;
  return lang === 'ar' ? parts[0] : parts.slice(1).join(' / ');
}

type Options = { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; signal?: AbortSignal; auth?: boolean };

export async function api<T = any>(path: string, { method = 'GET', body, signal, auth = true }: Options = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && token) headers.Authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(API_URL + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, signal });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    throw new ApiError('مفيش اتصال بالإنترنت. / No internet connection.', 0, 'OFFLINE');
  }
  let data: any = null;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok) {
    if (res.status === 401 && auth && token && onUnauthorized) onUnauthorized();
    throw new ApiError(data?.message || `Error ${res.status}`, res.status, data?.code);
  }
  return data as T;
}
