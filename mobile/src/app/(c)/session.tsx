// A guidance session: the person picks a day and an hour, and the team confirms it with them
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Btn, Chip, Cl, F1, Field, N, Page, Phone, Rw, Sqi, T, Tap, useTheme } from '@/kit';
import { addDays, dayName, dayShort, monthName, moment, parts, time, todayKey } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useInquiry, useWho } from '@/lib/inquiry';
import { useSession } from '@/lib/session';
import { Sent } from '@/screens/sent';

const HOURS = ['10:00', '11:00', '12:00', '13:00', '14:00', '15:00'];
export default function SessionPage() {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const { me } = useSession();
  const w = useWho();
  const { busy, send } = useInquiry();
  // the next five working days; Friday and Saturday are the weekend
  const days = useMemo(() => { const a: string[] = []; for (let i = 1; a.length < 5; i++) { const k = addDays(todayKey(), i); if (![5, 6].includes(new Date(`${k}T12:00:00Z`).getUTCDay())) a.push(k); } return a; }, []);
  const [d, setD] = useState(0);
  const [h, setH] = useState(1);
  const [why, setWhy] = useState('');
  const [done, setDone] = useState(false);
  const at = moment(days[d], HOURS[h]), p = parts(at);
  const words = (l: 'ar' | 'en') => `${dayName(at, l)} ${p.d} ${monthName(p.m, l)}${l === 'ar' ? '، ' : ', '}${time(at, l, true)}`;
  const book = async () => { if (await send({ name: w.name, phone: w.phone, email: w.email, inquiryType: 'جلسة إرشادية', subject: `جلسة إرشادية: ${words('ar')}`, message: `الموعد المطلوب: ${words('ar')} بتوقيت مكة المكرمة.${why.trim() ? `\n${why.trim()}` : ''}` })) setDone(true); };
  return (
    <Page t={t('جلسة إرشادية', 'Guidance session')} foot={<><F1><T f="b" lh={23}>{`${dayName(at, lang)} ${p.d} ${monthName(p.m, lang)}`}</T><T v="xs" c="ink3">{t(`${time(at, 'ar', true)} بتوقيت مكة`, `${time(at, 'en', true)}, Makkah time`)}</T></F1><Btn t={t('اطلب الموعد', 'Ask for this time')} disabled={!w.ok} loading={busy} onPress={book} style={{ width: 180 }} /></>}>
      <Rw g={14} style={{ paddingTop: 4 }}><Sqi n="compass" k="br" box={72} s={34} /><F1><T v="h2">{t('مرشد أكاديمي من نبراس', 'A Nibras academic adviser')}</T><T c="ink2">{t('عن بُعد، بمكالمة على رقمك', 'Remote, by a call to your number')}</T></F1></Rw>
      <T c="ink2" style={{ marginTop: 12 }}>{t('يساعدك على اختيار برنامجك أو خطوتك التالية. نؤكد لك الموعد على واتساب.', 'They help you choose your program or your next step. We confirm the time on WhatsApp.')}</T>
      <T v="h3" style={{ marginTop: 24, marginBottom: 10 }}>{t('اختر اليوم', 'Choose the day')}</T>
      <Rw g={8}>{days.map((k, i) => <Tap key={k} onPress={() => setD(i)} accessibilityState={{ selected: d === i }} accessibilityLabel={`${dayName(moment(k), lang)} ${parts(moment(k)).d}`} style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 12, borderRadius: 15, borderWidth: 1, borderColor: d === i ? c.br : c.line, backgroundColor: d === i ? c.br : c.card }}><T f="s" size={13} lh={19} c={d === i ? '#f3dfd6' : 'ink3'}>{dayShort(moment(k), lang)}</T><N size={20} lh={28} c={d === i ? '#fff' : 'ink'}>{parts(moment(k)).d}</N></Tap>)}</Rw>
      <T v="h3" style={{ marginTop: 24, marginBottom: 10 }}>{t('اختر الساعة', 'Choose the hour')}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4, rowGap: 8 }}>{HOURS.map((x, i) => <View key={x} style={{ width: '33.33%', paddingHorizontal: 4 }}><Chip t={time(moment(days[d], x), lang)} on={h === i} onPress={() => setH(i)} /></View>)}</View>
      <Cl g={18} style={{ marginTop: 24 }}>
        {me?.user.phone ? null : <><Field label={t('الاسم', 'Name')} value={w.name} onChange={w.setName} /><Phone label={t('رقم الجوال', 'Mobile')} value={w.phone} onChange={w.setPhone} /></>}
        <Field label={t('ماذا تريد أن تناقش؟', 'What would you like to discuss?')} hint={t('اختياري', 'optional')} lines={3} value={why} onChange={setWhy} placeholder={t('مثال: محتار بين ماجستير القيادة وإدارة الأعمال', 'For example: torn between two master programs')} />
      </Cl>
      <Sent open={done} onClose={() => { setDone(false); router.back(); }} t={t('وصل طلب الموعد', 'Your request arrived')} s={t(`${words('ar')} بتوقيت مكة. نؤكد لك الموعد على واتساب.`, `${words('en')}, Makkah time. We confirm it on WhatsApp.`)} />
    </Page>
  );
}
