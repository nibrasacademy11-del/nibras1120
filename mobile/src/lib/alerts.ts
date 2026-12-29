// The phone's own alerts. Three ways, so an alert always arrives:
//  1. push: the server sends it the moment it happens (needs the academy's Firebase project),
//  2. while the app is open it asks the server every few moments,
//  3. while it is closed, Android and iOS wake it now and then (about every 15 minutes) to look.
// Lectures and follow-ups are also planned on the phone itself, so they ring with no internet.
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { api, hasToken, setToken } from './api';
import { readConfig } from './config';
import { readJson, writeJson } from './kv';
import { FROM_SITE, SILENT, allowedAlerts } from './sells-nothing';
import { getItem } from './storage';

const TASK = 'nibras-alerts';
export type Reminder = { id: string; at: Date | string; title: string; body: string; link?: string };
export type Alert = { _id: string; type: string; titleAr: string; titleEn?: string; bodyAr?: string; bodyEn?: string; link?: string; readAt?: string | null; createdAt: string };
export const alertsPath = (staff: boolean, on: boolean) => (staff ? '/api/v2/notifications' : on ? '/api/v2/me/notifications' : null);

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: !quiet(), shouldSetBadge: true }) });

// "No sound after work": from 6 pm to 9 am, if the person asked for it
function quiet() { if (!readJson('quiet', false)) return false; const h = new Date().getHours(); return h >= 18 || h < 9; }

const offTypes = () => [...readJson<string[]>('alerts_off', []), ...SILENT];

// Shows on the phone what this phone has not shown yet. `alerts_seen` is the time of the newest one.
export async function showNew(items: Alert[]) {
  const seen = readJson('alerts_seen', 0);
  const off = offTypes();
  const fresh = items.filter((a) => !a.readAt && !off.includes(a.type) && +new Date(a.createdAt) > seen).sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));
  if (!fresh.length) return;
  writeJson('alerts_seen', +new Date(fresh[fresh.length - 1].createdAt));
  if (readJson('push_token', '') || !readJson('push', true)) return;   // the server already sent them, or the person turned them off
  const en = readJson<string>('lang', 'ar') === 'en';
  for (const a of fresh.slice(-5)) {
    await Notifications.scheduleNotificationAsync({
      identifier: a._id,
      content: { title: (en && a.titleEn) || a.titleAr, body: (en && a.bodyEn) || a.bodyAr || '', data: { link: a.link || '', id: a._id }, sound: !quiet() },
      trigger: Platform.OS === 'android' ? { channelId: quiet() ? 'quiet' : 'work' } : null,
    });
  }
}

async function look() {
  if (!hasToken()) { const t = await getItem('nibras_session'); if (!t) return; setToken(t); }
  const who = JSON.parse((await getItem('nibras_me')) || 'null');
  const path = alertsPath(!!who?.user?.isStaff, !!(await readConfig()).features?.alerts);
  if (!path) return;
  const r = allowedAlerts(await api<{ items: Alert[]; unread: number }>(path));
  await showNew(r.items || []);
  await Notifications.setBadgeCountAsync(r.unread || 0).catch(() => {});
}
TaskManager.defineTask(TASK, async () => {
  try { await look(); return BackgroundTask.BackgroundTaskResult.Success; } catch { return BackgroundTask.BackgroundTaskResult.Failed; }
});

async function channels() {
  if (Platform.OS !== 'android') return;
  const base = { lightColor: '#7c1027', lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE };
  await Notifications.setNotificationChannelAsync('work', { ...base, name: 'تنبيهات نبراس', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 180, 120, 180] });
  await Notifications.setNotificationChannelAsync('times', { ...base, name: 'المواعيد والمحاضرات', importance: Notifications.AndroidImportance.HIGH });
  await Notifications.setNotificationChannelAsync('quiet', { ...base, name: 'من غير صوت', importance: Notifications.AndroidImportance.LOW, sound: null, enableVibrate: false });
}

async function push() {
  const f = (await readConfig()).features;
  // the server sends to this kind of phone; if it stops, the phone goes back to showing them itself
  if (!(Platform.OS === 'ios' ? f?.pushIos : f?.push)) { if (readJson('push_token', '')) writeJson('push_token', null); return; }
  // Without the academy's Firebase file inside the app this fails, and the other two ways stay on
  const t = await Notifications.getDevicePushTokenAsync();
  const token = String(t.data || '');
  if (!token) return;
  await api('/api/v2/me/devices', { method: 'POST', body: { token, platform: t.type, channel: FROM_SITE ? 'site' : 'store', lang: readJson('lang', 'ar'), off: offTypes(), quiet: readJson('quiet', false) } });
  writeJson('push_token', token);
}

// The person changed which alerts they want, or the language: the server is told
export const syncDevice = () => (hasToken() && readJson('push', true) ? push().catch(() => {}) : Promise.resolve());

export async function allowed(): Promise<'yes' | 'no' | 'ask'> {
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'yes' : p.canAskAgain ? 'ask' : 'no';
}
export async function askAgain() { const p = await Notifications.requestPermissionsAsync(); if (p.granted) await startAlerts(); return p.granted; }

// first: someone has just signed in here, so what happened before today is not shown again
export async function startAlerts(first = false) {
  if (first || !readJson('alerts_seen', 0)) writeJson('alerts_seen', Date.now());
  await channels();
  let p = await Notifications.getPermissionsAsync();
  if (!p.granted && p.canAskAgain && (first || !readJson('push_asked', false))) { writeJson('push_asked', true); p = await Notifications.requestPermissionsAsync(); }
  if (!p.granted) return;
  await push().catch(() => writeJson('push_token', null));
  await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 }).catch(() => {});
}

export async function stopAlerts() {
  const token = readJson('push_token', '');
  if (token && hasToken()) await api('/api/v2/me/devices', { method: 'DELETE', body: { token } }).catch(() => {});
  writeJson('push_token', null);
  await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
  await Notifications.setBadgeCountAsync(0).catch(() => {});
  if (await TaskManager.isTaskRegisteredAsync(TASK)) await BackgroundTask.unregisterTaskAsync(TASK).catch(() => {});
}

// Lectures and follow-ups planned on the phone: the list replaces the one planned before
export async function planReminders(items: Reminder[]) {
  if (!(await Notifications.getPermissionsAsync()).granted) return;
  const old = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(old.filter((n) => n.identifier.startsWith('at:')).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  const soon = items.map((x) => ({ ...x, when: new Date(x.at) })).filter((x) => +x.when > Date.now() + 5000).sort((a, b) => +a.when - +b.when).slice(0, 50);
  for (const x of soon) {
    await Notifications.scheduleNotificationAsync({
      identifier: `at:${x.id}`,
      content: { title: x.title, body: x.body, data: { link: x.link || '' }, sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: x.when, channelId: 'times' },
    });
  }
}

export function onAlertTap(go: (link: string) => void) {
  const open = (r: Notifications.NotificationResponse | null) => { const link = String(r?.notification.request.content.data?.link || ''); if (link) { Notifications.clearLastNotificationResponse(); go(link); } };
  open(Notifications.getLastNotificationResponse());
  const sub = Notifications.addNotificationResponseReceivedListener(open);
  return () => sub.remove();
}
