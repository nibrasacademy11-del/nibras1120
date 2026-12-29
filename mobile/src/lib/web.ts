// Website pages the app opens inside its own browser sheet. A page that needs the customer signed
// in (a certificate or a receipt as a PDF) gets a one-time link from the server, valid for a
// minute, so the customer never types their password again.
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { API_URL, api } from './api';
import type { Lang } from './i18n';

const LOOK = { toolbarColor: '#7c1027', controlsColor: '#f0d29a' };
// The website's certificate page without its menu, so the page leads nowhere else
export const certificatePath = (id: string, lang: Lang) => `/pages/${lang}/certificate.html?id=${encodeURIComponent(id)}&bare=1`;
// A receipt on the website's own paper, to look at or keep as a PDF; the same page without its menu
export const receiptPath = (id: string, lang: Lang) => `/pages/${lang}/my-document.html?type=receipt&id=${encodeURIComponent(id)}&bare=1`;
export function openPublic(path: string) {
  return WebBrowser.openBrowserAsync(path.startsWith('http') ? path : `${API_URL}${path}`, LOOK);
}
export async function openSignedIn(path: string) {
  // a browser blocks a window that opens after a wait, so the web build opens it first
  const early = Platform.OS === 'web' ? window.open('about:blank', '_blank') : null;
  try {
    const r = await api<{ url: string }>('/api/auth/app/handoff', { method: 'POST', body: { to: path } });
    if (early) { early.location.href = r.url; return; }
    await WebBrowser.openBrowserAsync(r.url, LOOK);
  } catch (e) { early?.close(); throw e; }
}

