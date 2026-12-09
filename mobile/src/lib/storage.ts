// Keeps the session token: the phone's secure store (Keychain on iPhone, Keystore on Android).
// SecureStore does not exist on the web build, which is only for trying the app in a browser;
// there the token lives in localStorage.
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const web = Platform.OS === 'web';

export async function getItem(key: string): Promise<string | null> {
  if (web) {
    try { return globalThis.localStorage?.getItem(key) ?? null; } catch { return null; }
  }
  try { return await SecureStore.getItemAsync(key); } catch { return null; }
}

export async function setItem(key: string, value: string): Promise<void> {
  if (web) {
    try { globalThis.localStorage?.setItem(key, value); } catch { /* private mode */ }
    return;
  }
  await SecureStore.setItemAsync(key, value, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK });
}

export async function removeItem(key: string): Promise<void> {
  if (web) {
    try { globalThis.localStorage?.removeItem(key); } catch { /* private mode */ }
    return;
  }
  try { await SecureStore.deleteItemAsync(key); } catch { /* already gone */ }
}
