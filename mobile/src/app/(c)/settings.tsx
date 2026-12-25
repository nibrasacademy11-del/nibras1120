import * as Application from 'expo-application';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { Page, Row, T, Toggle, ask, toast } from '@/kit';
import { allowed, askAgain, syncDevice } from '@/lib/alerts';
import { api, errorText } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useRemind } from '@/lib/mine';
import { forgetSaved, useOff } from '@/lib/saved';
import { useSession } from '@/lib/session';
import { Lab } from '@/screens/bits';
import { LangSeg, LookSeg, SecurityRows } from '@/screens/security';

const KINDS = { groups: ['group_message'], money: ['payment_reminder', 'payment_rejected'] };
export default function Settings() {
  const { t, lang } = useI18n();
  const { me } = useSession();
  const [remind, setRemind] = useRemind();
  const [off, setOff] = useOff();
  const [may, setMay] = useState<'yes' | 'no' | 'ask'>('yes');
  useEffect(() => { if (Platform.OS !== 'web') allowed().then(setMay); }, []);
  const allow = async () => { if (may === 'ask') setMay((await askAgain()) ? 'yes' : 'no'); else Linking.openSettings(); };
  const kind = (k: keyof typeof KINDS) => ({ on: !KINDS[k].some((x) => off.includes(x)), onChange: (on: boolean) => { setOff(on ? off.filter((x) => !KINDS[k].includes(x)) : [...off, ...KINDS[k]]); syncDevice(); } });
  const wipe = async () => { if (await ask({ t: t('مسح بيانات هذا الجهاز؟', 'Wipe this phone’s data?'), s: t('تُحذف المفضلة والسلة والملاحظات من هذا الجهاز، ولا يمكن استرجاعها.', 'Favourites, cart and notes on this phone are deleted and cannot be brought back.'), yes: t('امسح', 'Wipe'), bad: true })) { forgetSaved(); toast(t('مُسحت بيانات الجهاز', 'This phone is wiped')); } };
  const leave = async () => {
    if (!await ask({ t: t('طلب حذف الحساب؟', 'Ask to delete your account?'), s: t('يراجع الفريق الطلب ويتواصل معك. بعد الحذف لا يمكن استرجاع الحساب.', 'The team reviews it and contacts you. A deleted account cannot be brought back.'), yes: t('أرسل الطلب', 'Send the request'), bad: true })) return;
    try { await api('/api/v2/complaints', { method: 'POST', body: { subject: 'طلب حذف الحساب', description: 'أرغب في حذف حسابي وبياناتي من أكاديمية نبراس. أُرسل الطلب من تطبيق الموبايل.', category: 'other', priority: 'normal' } }); toast(t('وصل طلبك، وسيتواصل معك الفريق', 'Your request arrived; the team will contact you')); } catch (e) { toast(errorText(e, lang), true); }
  };
  return (
    <Page t={t('الإعدادات', 'Settings')}>
      {me ? (
        <>
          <Lab t={t('الإشعارات', 'Alerts')} first />
          {may === 'yes' ? null : <Row icon="bell-off" k="bad" t={t('الإشعارات مقفولة على هذا الهاتف', 'Alerts are off on this phone')} s={t('اضغط لتشغيلها', 'Press to turn them on')} onPress={allow} />}
          <Toggle icon="calendar-clock" t={t('تذكير المحاضرات', 'Lecture reminders')} s={t('قبل الموعد بساعة وبعشر دقائق', 'An hour before, and 10 minutes before')} on={remind} onChange={setRemind} />
          <Toggle icon="messages-square" t={t('رسائل المجموعات', 'Group messages')} {...kind('groups')} />
          <Toggle icon="credit-card" t={t('الأقساط والمدفوعات', 'Instalments and payments')} {...kind('money')} />
        </>
      ) : null}
      <Lab t={t('المظهر', 'Look')} first={!me} /><LookSeg />
      <Lab t={t('اللغة', 'Language')} /><LangSeg />
      {me ? <><Lab t={t('الدخول والأمان', 'Sign-in and security')} /><SecurityRows /></> : null}
      <Lab t={t('الخصوصية', 'Privacy')} />
      <Row icon="file-text" t={t('سياسة الخصوصية', 'Privacy policy')} onPress={() => router.push('/policy/privacy' as any)} />
      <Row icon="eraser" t={t('مسح بيانات هذا الجهاز', 'Wipe this phone’s data')} s={t('المفضلة والسلة والملاحظات', 'Favourites, cart and notes')} onPress={wipe} />
      {me ? <Row icon="trash-2" k="bad" badT t={t('حذف الحساب', 'Delete the account')} s={t('طلب يراجعه الفريق', 'A request the team reviews')} onPress={leave} /> : null}
      <T v="sm" c="ink3" center style={{ paddingTop: 22 }}>{t(`نبراس، الإصدار ${Application.nativeApplicationVersion || '1.0.0'}`, `Nibras, version ${Application.nativeApplicationVersion || '1.0.0'}`)}</T>
    </Page>
  );
}
