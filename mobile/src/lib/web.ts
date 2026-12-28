// Website pages the app opens inside its own browser sheet. A page that needs the customer signed
// in (paying, a certificate's PDF, a receipt) gets a one-time link from the server, valid for a
// minute, so the customer never types their password again.
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { SELLS } from '@/lib/shop';
import { API_URL, api } from './api';
import type { Lang } from './i18n';
import type { CartItem } from './saved';

const LOOK = { toolbarColor: '#5a020e', controlsColor: '#e0bc72' };
// The website's certificate page without its menu, so the page leads nowhere else
export const certificatePath = (id: string, lang: Lang) => `/pages/${lang}/certificate.html?id=${encodeURIComponent(id)}${SELLS ? '' : '&bare=1'}`;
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

// Paying is on the website only (the owner's decision, 25 Dec 2026): its payment page opens with
// the cart in it, the customer signed in and their details written, so they only confirm.
export const checkoutPath = (cart: CartItem[], lang: Lang) => `/pages/${lang}/checkout.html?from=app${cart.length ? `&cart=${cart.slice(0, 20).map((x) => x.id + (x.pdf ? '~pdf' : '')).join(',')}` : ''}`;
export const openCheckout = (cart: CartItem[], lang: Lang, signedIn: boolean) => (signedIn ? openSignedIn(checkoutPath(cart, lang)) : openPublic(checkoutPath(cart, lang)));
// Instalments: the payments part of the customer's page, with the accounts and the receipt
export const openPayments = (lang: Lang) => openSignedIn(`/pages/${lang}/profile.html#payments`);
