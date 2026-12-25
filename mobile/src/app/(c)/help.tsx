import { router } from 'expo-router';
import { View } from 'react-native';
import { Acc, Glyph, Icon, Page, Row, Rw, T, Tap, useTheme, type IconName } from '@/kit';
import { useAppConfig } from '@/lib/config';
import { FAQ } from '@/lib/faq';
import { useI18n } from '@/lib/i18n';
import { call, useTalk } from '@/screens/talk';

export default function Help() {
  const { t } = useI18n();
  const { c } = useTheme();
  const { whatsapp } = useAppConfig();
  const talk = useTalk();
  const ways: [IconName | 'wa', string, () => void][] = [['wa', t('واتساب', 'WhatsApp'), () => talk()], ['phone', t('اتصال', 'Call'), () => call(`+${whatsapp}`)], ['mail', t('راسلنا', 'Write to us'), () => router.push('/contact' as any)]];
  return (
    <Page t={t('مركز المساعدة', 'Help centre')}>
      <Rw g={12} style={{ marginTop: 6 }}>{ways.map(([ic, w, f]) => <Tap key={w} onPress={f} style={{ flex: 1, alignItems: 'center', gap: 7 }}><View style={{ alignSelf: 'stretch', height: 84, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.fld }}>{ic === 'wa' ? <Glyph k="wa" s={28} c="ok" /> : <Icon n={ic} s={26} c="brt" />}</View><T f="b" size={14.5}>{w}</T></Tap>)}</Rw>
      <T v="h2" style={{ marginTop: 28, marginBottom: 4 }}>{t('الأسئلة الشائعة', 'Common questions')}</T>
      {FAQ.map(([q, a], i) => <Acc key={i} t={t(...q)} first={!i}><T c="ink2" lh={27}>{t(...a)}</T></Acc>)}
      <T v="h2" style={{ marginTop: 26, marginBottom: 4 }}>{t('تحتاج شيئاً آخر؟', 'Need something else?')}</T>
      <Row icon="calendar-heart" t={t('احجز جلسة إرشادية', 'Book a guidance session')} s={t('مع مرشد أكاديمي', 'With an academic adviser')} onPress={() => router.push('/session' as any)} />
      <Row icon="message-circle-warning" t={t('أرسل شكوى أو ملاحظة', 'Send a complaint or a note')} s={t('وتابع الرد عليها من هنا', 'And follow the answer here')} onPress={() => router.push('/complaint' as any)} />
    </Page>
  );
}
