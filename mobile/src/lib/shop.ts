// Whether this copy of the app may show prices and lead to paying (28 Dec 2026).
// Apple does not allow an app to sell lessons, or point to paying for them, outside its own
// purchases. So the iPhone app shows what the customer already has and nothing about buying:
// no prices, cart, amounts due, or links to the website's shop. Never turn it on after a review.
// EXPO_PUBLIC_STORE=play builds the Android app the same way, for Google Play.
import { Platform } from 'react-native';

export const SELLS = Platform.OS !== 'ios' && !process.env.EXPO_PUBLIC_STORE;

// Reminders of what is owed are not shown there either (the customer still gets them by email).
// Only customers get this type; the team's own finance alerts are not touched.
export const SILENT: string[] = SELLS ? [] : ['payment_reminder'];
export function allowedAlerts<A extends { items: { type: string; readAt?: string | null }[]; unread: number }>(r: A): A {
  if (SELLS) return r;
  const out = r.items.filter((a) => SILENT.includes(a.type));
  return out.length ? { ...r, items: r.items.filter((a) => !SILENT.includes(a.type)), unread: Math.max(0, r.unread - out.filter((a) => !a.readAt).length) } : r;
}
