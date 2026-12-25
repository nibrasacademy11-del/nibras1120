// The web build is for trying the app in a browser: the bell works, the phone's own alerts do not
export type Reminder = { id: string; at: Date | string; title: string; body: string; link?: string };
export type Alert = { _id: string; type: string; titleAr: string; titleEn?: string; bodyAr?: string; bodyEn?: string; link?: string; readAt?: string | null; createdAt: string };
export const alertsPath = (staff: boolean, on: boolean) => (staff ? '/api/v2/notifications' : on ? '/api/v2/me/notifications' : null);
export async function startAlerts(_first = false) {}
export async function stopAlerts() {}
export async function showNew(_items: Alert[]) {}
export async function planReminders(_items: Reminder[]) {}
export async function allowed(): Promise<'yes' | 'no' | 'ask'> { return 'no'; }
export async function askAgain() { return false; }
export function onAlertTap(_go: (link: string) => void) { return () => {}; }
export async function syncDevice() {}
