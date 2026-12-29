import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Chip, Cl, Field, Ib, Page, Phone, Row, Rw, T, useTheme } from '@/kit';
import { useCatalog, type Level } from '@/lib/catalog';
import { useAppConfig } from '@/lib/config';
import { ltr } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useInquiry, useWho } from '@/lib/inquiry';
import { Sent } from '@/screens/sent';
import { call, mailTo, openUrl, useTalk } from '@/screens/talk';

const TOPICS: [string, string][] = [['استفسار عام', 'General'], ['الدورات', 'Courses'], ['الدبلومات', 'Diplomas'], ['الماجستير', 'Master'], ['الدكتوراه', 'Doctorate'], ['تدريب الشركات', 'Company training'], ['مراكز التدريب', 'Training centres'], ['الدفع والرسوم', 'Payment and fees'], ['الشهادات', 'Certificates']];
const LEVEL_TOPIC: Record<Level, number> = { course: 1, diploma: 2, master: 3, phd: 4 };
export default function Contact() {
  const { t } = useI18n();
  const { c } = useTheme();
  const { whatsapp, email } = useAppConfig();
  const talk = useTalk();
  const w = useWho();
  const { busy, send } = useInquiry();
  // Opened from a program: the question starts with its name
  const { program } = useLocalSearchParams<{ program?: string }>();
  const about = useCatalog().get(program || '');
  const [picked, setAt] = useState<number | null>(null);
  const [typed, setMsg] = useState<string | null>(null);
  const at = picked ?? (about ? LEVEL_TOPIC[about.level] : 0);
  const msg = typed ?? (about ? t(`أرغب في معرفة المزيد عن: ${about.title}`, `I would like to know more about: ${about.title}`) : '');
  const [done, setDone] = useState(false);
  const go = async () => { if (await send({ name: w.name, phone: w.phone, email: w.email, inquiryType: TOPICS[at][0], subject: TOPICS[at][0], message: msg })) { setMsg(''); setDone(true); } };
  const map = (q: string) => openUrl(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`);
  return (
    <Page t={t('تواصل معنا', 'Contact us')}>
      <T v="h1" size={22} lh={34} style={{ marginTop: 4 }}>{t('أرسل استفسارك', 'Send your question')}</T>
      <T c="ink2" style={{ marginBottom: 14 }}>{t('يصل إلى فريق نبراس، ونتواصل معك على رقمك.', 'It reaches the Nibras team, and we contact you on your number.')}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{TOPICS.map((x, i) => <Chip key={i} t={t(...x)} on={at === i} onPress={() => setAt(i)} />)}</View>
      <Cl g={18} style={{ marginTop: 20 }}>
        <Field label={t('الاسم', 'Name')} value={w.name} onChange={w.setName} autoComplete="name" />
        <Phone label={t('رقم الجوال', 'Mobile')} value={w.phone} onChange={w.setPhone} />
        <Field label={t('رسالتك', 'Your message')} lines={4} value={msg} onChange={setMsg} placeholder={t('اكتب سؤالك هنا', 'Write your question')} />
        <Btn t={t('إرسال', 'Send')} disabled={!w.ok || msg.trim().length < 2} loading={busy} onPress={go} />
      </Cl>
      <T v="h2" style={{ marginTop: 32, marginBottom: 4 }}>{t('فروعنا', 'Our branches')}</T>
      <Row icon="map-pin" k="go" t={t('المقر الرئيسي', 'Head office')} s={t('الشيخ زايد، الجيزة، مصر', 'Sheikh Zayed, Giza, Egypt')} end={<Ib n="navigation" s={20} kind="f" label={t('على الخريطة', 'On the map')} onPress={() => map('Nibras Academy, Sheikh Zayed, Giza, Egypt')} />} />
      <Row icon="map-pin" k="go" t={t('فرع الإمارات', 'UAE branch')} s={t(`عجمان، منطقة الأعمال، مكتب ${ltr('C1-1F-SF6886')}`, 'Ajman, Business Zone, office C1-1F-SF6886')} end={<Ib n="navigation" s={20} kind="f" label={t('على الخريطة', 'On the map')} onPress={() => map('Ajman Free Zone, C1 building, Ajman, UAE')} />} />
      <Row icon="phone" t={ltr(`+${whatsapp.replace(/^(20)(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3 $4')}`)} s={t('هاتف وواتساب', 'Phone and WhatsApp')} onPress={() => call(`+${whatsapp}`)} end={<Rw><Ib glyph="wa" s={20} kind="f" c={c.ok} label={t('واتساب', 'WhatsApp')} onPress={() => talk()} /></Rw>} />
      <Row icon="mail" t={ltr(email)} s={t('البريد الإلكتروني', 'Email')} onPress={() => mailTo(email)} />
      <Sent open={done} onClose={() => setDone(false)} />
    </Page>
  );
}
