// The look, the language and the security rows: the same in a customer's settings and the team's
import { useState } from 'react';
import { Platform } from 'react-native';
import { ActivityIndicator, View } from 'react-native';
import { Btn, Row, Seg, Sheet, T, Tag, Toggle, ask, toast, useTheme } from '@/kit';
import { api, errorText } from '@/lib/api';
import { syncDevice } from '@/lib/alerts';
import { ago } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useQuery } from '@/lib/query';
import { useSession } from '@/lib/session';
import { PasswordForm } from './password';

export function LookSeg() {
  const { t } = useI18n();
  const { mode, setMode } = useTheme();
  return <Seg at={mode} onPick={setMode} items={[{ k: 'auto', t: t('حسب الجهاز', 'Phone') }, { k: 'light', t: t('فاتح', 'Light') }, { k: 'dark', t: t('داكن', 'Dark') }] as any} style={{ marginTop: 8 }} />;
}
export function LangSeg() {
  const { lang, setLang } = useI18n();
  return <Seg at={lang} onPick={async (l) => { await setLang(l); syncDevice(); }} items={[{ k: 'ar', t: 'العربية' }, { k: 'en', t: 'English' }]} style={{ marginTop: 8 }} />;
}

type Device = { id: string; ip?: string; userAgent?: string; createdAt: string; lastSeenAt?: string; current: boolean };
const deviceName = (ua = '', t: (a: string, b: string) => string) => {
  if (/okhttp|CFNetwork|Expo|Nibras/i.test(ua)) return t('تطبيق نبراس', 'Nibras app');
  const os = /iPhone|iPad/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : '';
  const b = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return [b, os].filter(Boolean).join(' · ') || t('جهاز غير معروف', 'Unknown device');
};
function Devices({ onClose }: { onClose: () => void }) {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const q = useQuery<{ sessions: Device[] }>('/api/v2/me/sessions', { fresh: 0 });
  const [busy, setBusy] = useState('');
  const out = async (d?: Device) => {
    setBusy(d?.id || 'all');
    try { if (d) await api(`/api/v2/me/sessions/${d.id}`, { method: 'DELETE' }); else await api('/api/v2/me/sessions/revoke-others', { method: 'POST', body: {} }); await q.reload(); toast(t('تم تسجيل الخروج', 'Signed out')); if (!d) onClose(); } catch (e) { toast(errorText(e, lang), true); }
    setBusy('');
  };
  const list = q.data?.sessions || [];
  return (
    <>
      {!q.data ? <ActivityIndicator color={c.gold} style={{ margin: 30 }} /> : list.map((d) => (
        <Row key={d.id} icon={/iPhone|Android|okhttp|CFNetwork/i.test(d.userAgent || '') ? 'smartphone' : 'globe'} t={deviceName(d.userAgent, t)} s={ago(d.lastSeenAt || d.createdAt, lang)} end={d.current ? <Tag k="ok" t={t('هذا الجهاز', 'This phone')} /> : <Btn sm k="s" t={t('خروج', 'Sign out')} loading={busy === d.id} onPress={() => out(d)} />} />
      ))}
      {list.length > 1 ? <Btn k="l" t={t('تسجيل الخروج من كل الأجهزة الأخرى', 'Sign out everywhere else')} loading={busy === 'all'} onPress={() => out()} style={{ marginTop: 12 }} /> : null}
    </>
  );
}

export function SecurityRows() {
  const { t } = useI18n();
  const { biometrics, setBiometrics } = useSession();
  const [open, setOpen] = useState<'' | 'pass' | 'devices'>('');
  const lock = async (on: boolean) => { if (!(await setBiometrics(on)) && on) toast(t('فعّل بصمة الإصبع أو الوجه من إعدادات الهاتف أولاً.', 'Turn on the fingerprint or face lock in your phone settings first.'), true); };
  return (
    <View>
      {Platform.OS === 'web' ? null : <Toggle icon="scan-face" t={t('الدخول بالبصمة أو الوجه', 'Fingerprint or face lock')} s={t('يُقفل التطبيق إذا تركته دقائق', 'The app locks when you leave it for minutes')} on={biometrics} onChange={lock} />}
      <Row icon="lock-keyhole" t={t('تغيير كلمة المرور', 'Change the password')} onPress={() => setOpen('pass')} />
      <Row icon="smartphone" t={t('الأجهزة المسجّلة', 'Signed-in devices')} s={t('سجّل الخروج من أي جهاز لا تعرفه', 'Sign out of any device you do not know')} onPress={() => setOpen('devices')} />
      <Sheet open={open === 'pass'} onClose={() => setOpen('')} t={t('تغيير كلمة المرور', 'Change the password')}><PasswordForm onDone={() => { setOpen(''); toast(t('تم تغيير كلمة المرور', 'Password changed')); }} /></Sheet>
      <Sheet open={open === 'devices'} onClose={() => setOpen('')} t={t('الأجهزة المسجّلة', 'Signed-in devices')}>{open === 'devices' ? <Devices onClose={() => setOpen('')} /> : null}</Sheet>
    </View>
  );
}
export function useSignOut() {
  const { t } = useI18n();
  const { signOut } = useSession();
  return async () => { if (await ask({ t: t('تسجيل الخروج؟', 'Sign out?'), s: t('تبقى المفضلة والسلة محفوظة على هذا الجهاز.', 'Your favourites and cart stay on this phone.'), yes: t('تسجيل الخروج', 'Sign out') })) await signOut(); };
}
