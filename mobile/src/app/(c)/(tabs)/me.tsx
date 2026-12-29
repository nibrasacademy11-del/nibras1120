import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Btn, Cl, Clock, F1, Field, Icon, Mark, N, Rise, Row, Rw, Sheet, Stars, T, Tag, Tap, WINE, toast, useTheme, type IconName } from '@/kit';
import { API_URL, api, errorText } from '@/lib/api';
import { setLearn } from '@/lib/browse';
import { useAppConfig } from '@/lib/config';
import { date } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useQuery } from '@/lib/query';
import { useFavs } from '@/lib/saved';
import { useSession } from '@/lib/session';
import { share } from '@/lib/share';
import { Avatar } from '@/screens/avatar';
import { Lab } from '@/screens/bits';
import { useSignOut } from '@/screens/security';

const go = (p: string) => () => router.push(p as any);
export default function MeTab() {
  const { t } = useI18n();
  const { c } = useTheme();
  const top = useSafeAreaInsets().top;
  const { me } = useSession();
  const { stores } = useAppConfig();
  const favs = useFavs();
  const file = useQuery<{ customerNo: string; account: { createdAt: string } }>(me ? '/api/v2/my/profile' : null, { fresh: 300 });
  const out = useSignOut();
  const [rate, setRate] = useState(false);
  const badge = (n: number) => (n ? <Tag t={String(n)} /> : undefined);
  const more = (
    <>
      <Lab t={t('نبراس', 'Nibras')} />
      <Row icon="shield-check" t={t('مركز التحقق', 'Verification centre')} s={t('تأكد من شهادة أو جهة أو مستند', 'Check a certificate, a body or a document')} onPress={go('/verify')} />
      <Row icon="building-2" t={t('نبراس للأعمال', 'Nibras for business')} s={t('تدريب الشركات ومراكز التدريب', 'For companies and training centres')} onPress={go('/business')} />
      <Row icon="info" t={t('عن نبراس', 'About Nibras')} s={t('من نحن، والاعتمادات، والسياسات', 'Who we are, accreditation, policies')} onPress={go('/about')} />
      <Row icon="newspaper" t={t('المقالات', 'Articles')} onPress={go('/blog')} />
      <Row icon="gift" t={t('المنح المدعومة', 'Supported grants')} onPress={go('/grants')} />
      <Lab t={t('المساعدة', 'Help')} />
      <Row icon="circle-help" t={t('مركز المساعدة', 'Help centre')} s={t('أسئلة شائعة، وتواصل، وشكوى', 'Questions, contact, complaints')} onPress={go('/help')} />
      <Row icon="calendar-heart" t={t('جلسة إرشادية', 'Guidance session')} s={t('موعد مع مرشد أكاديمي', 'A time with an academic adviser')} onPress={go('/session')} />
      {me || stores.android || stores.ios ? <Row icon="star" t={t('قيّم التطبيق', 'Rate the app')} onPress={() => setRate(true)} /> : null}
      <Row icon="share-2" t={t('شارك التطبيق', 'Share the app')} onPress={() => share(t(`أكاديمية نبراس للتدريب والتأهيل المهني\n${API_URL}`, `Nibras Academy for training\n${API_URL}/en`))} />
      <Row icon="settings" t={t('الإعدادات', 'Settings')} s={t('الإشعارات والمظهر واللغة والأمان', 'Alerts, look, language, security')} onPress={go('/settings')} />
    </>
  );
  if (!me) return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Clock light />
      <Body>
        <View style={{ ...WINE, paddingTop: top + 14, paddingHorizontal: 20, paddingBottom: 24 }}>
          <Rise w={116} a="#cf9f52" b="rgba(255,255,255,.85)" style={{ position: 'absolute', end: 22, top: top + 18 }} />
          <T v="h1" c="#fff" accessibilityRole="header">{t('حسابي', 'My account')}</T>
          <T c="#f3dfd6" size={16} lh={27} style={{ marginTop: 48, marginBottom: 16 }}>{t('سجّل دخولك لتتابع برامجك ومحاضراتك وشهاداتك.', 'Sign in to follow your programs, lectures and certificates.')}</T>
          <Rw g={10}><Btn k="g" t={t('تسجيل الدخول', 'Sign in')} onPress={go('/login')} style={{ flex: 1 }} /><Btn k="w" t={t('حساب جديد', 'New account')} onPress={go('/register')} style={{ flex: 1 }} /></Rw>
        </View>
        <View style={{ paddingHorizontal: 20 }}>
          <Lab t={t('قائمتي', 'My list')} />
          <Row icon="heart" t={t('المفضلة', 'Favourites')} s={t('البرامج التي حفظتها', 'Programs you saved')} end={badge(favs.length)} onPress={go('/fav')} />
          {more}
        </View>
      </Body>
    </View>
  );
  const tiles: [IconName, string, () => void][] = [['award', t('شهاداتي', 'Certificates'), () => { setLearn({ tab: 'certs' }); router.navigate('/learn' as any); }], ['receipt-text', t('إيصالاتي', 'Receipts'), go('/orders')], ['heart', t('المفضلة', 'Favourites'), go('/fav')], ['calendar-days', t('الجدول', 'Schedule'), () => { setLearn({ tab: 'week' }); router.navigate('/learn' as any); }]];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: top + 2 }}>
      <Clock />
      <Body px={20} refresh={{ refreshing: file.refreshing, refresh: file.refresh }}>
        <View style={{ minHeight: 52, justifyContent: 'center' }}><T v="h1" accessibilityRole="header">{t('حسابي', 'My account')}</T></View>
        <Tap onPress={go('/profile')} accessibilityLabel={t('بياناتي', 'My details')} style={{ marginTop: 6, padding: 20, borderRadius: 22, ...WINE }}>
          <Rw g={14}><Avatar name={me.user.name} s={62} /><F1><T f="d" size={19} lh={28} c="#fff" lines={2}>{me.user.name}</T><T v="sm" c="#f3dfd6">{file.data ? t(`متدرب منذ ${date(file.data.account.createdAt, 'ar', { year: true })}`, `Since ${date(file.data.account.createdAt, 'en', { year: true })}`) : me.user.email}</T></F1><Icon n="chevron-left" s={22} c="#fff" /></Rw>
          <Rw style={{ justifyContent: 'space-between', marginTop: 18 }}><View><T v="sm" c="#f3dfd6">{t('رقم المتدرب', 'Trainee number')}</T><N size={17} lh={26} c="#fff">{file.data?.customerNo || '—'}</N></View><Mark s={50} /></Rw>
        </Tap>
        <Rw g={8} style={{ marginTop: 18 }}>{tiles.map(([ic, w, f]) => <Tap key={w} onPress={f} style={{ flex: 1, alignItems: 'center', gap: 7 }}><View style={{ width: 56, height: 52, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: c.rs }}><Icon n={ic} s={22} c="brt" /></View><T f="b" size={13.5} lh={20}>{w}</T></Tap>)}</Rw>
        {more}
        <Btn k="s" icon="log-out" t={t('تسجيل الخروج', 'Sign out')} onPress={out} style={{ marginTop: 18 }} />
      </Body>
      <RateSheet open={rate} onClose={() => setRate(false)} />
    </View>
  );
}
function RateSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, lang } = useI18n();
  const [n, setN] = useState(0);
  const [w, setW] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => { setBusy(true); try { await api('/api/v2/my/ratings', { method: 'POST', body: { kind: 'service', score: n, comment: w.trim() ? `التطبيق: ${w.trim()}` : 'التطبيق' } }); toast(t('شكراً، وصل تقييمك', 'Thank you, your rating arrived')); setN(0); setW(''); onClose(); } catch (e) { toast(errorText(e, lang), true); } setBusy(false); };
  return (
    <Sheet open={open} onClose={onClose}>
      <Cl g={14} style={{ alignItems: 'center' }}>
        <T v="h2" center>{t('كيف كانت تجربتك مع التطبيق؟', 'How is the app for you?')}</T>
        <Stars v={n} onPick={setN} s={38} />
        <View style={{ alignSelf: 'stretch' }}><Field label={t('ما الذي نحسّنه؟', 'What should we improve?')} hint={t('اختياري', 'optional')} lines={3} value={w} onChange={setW} placeholder={t('اكتب ملاحظتك', 'Write your note')} /></View>
        <Btn t={t('أرسل التقييم', 'Send the rating')} disabled={!n} loading={busy} onPress={send} style={{ alignSelf: 'stretch' }} />
      </Cl>
    </Sheet>
  );
}
