// Website pages the app opens inside its own browser sheet. A page that needs the customer signed
// in (a certificate's PDF, a receipt) gets a one-time link from the server, valid for a minute,
// so the customer never types their password again.
import * as WebBrowser from 'expo-web-browser';
import { API_URL, api } from './api';

export function openPublic(path: string) {
  return WebBrowser.openBrowserAsync(path.startsWith('http') ? path : `${API_URL}${path}`, { toolbarColor: '#5a020e', controlsColor: '#e0bc72' });
}

export async function openSignedIn(path: string) {
  const r = await api<{ url: string }>('/api/auth/app/handoff', { method: 'POST', body: { to: path } });
  return WebBrowser.openBrowserAsync(r.url, { toolbarColor: '#5a020e', controlsColor: '#e0bc72' });
}
