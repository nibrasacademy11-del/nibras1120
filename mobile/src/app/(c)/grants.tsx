import { useState } from 'react';
import { View } from 'react-native';
import { Body, Btn, Cl, Clock, Cover, F1, Field, Fly, Icon, Phone, Rw, Sheet, T, Tag, useFly, useTheme } from '@/kit';
import { useI18n } from '@/lib/i18n';
import { useInquiry, useWho } from '@/lib/inquiry';
import { readJson, writeJson } from '@/lib/kv';
import { PhotoHead } from '@/screens/bits';
import { useTalk } from '@/screens/talk';

export default function Grants() {
  const { t } = useI18n();
  const { c } = useTheme();
  const { solid, onScroll } = useFly(180);
  const talk = useTalk();
  const w = useWho();
  const { busy, send } = useInquiry();
  const [told, setTold] = useState(() => readJson('grant_told', false));
  const [open, setOpen] = useState(false);
  const go = async () => { if (await send({ name: w.name, phone: w.phone, email: w.email, inquiryType: 'المنح المدعومة', subject: 'أبلغني عند فتح التقديم على المنحة', message: 'أرغب في إبلاغي عند فتح التقديم على منحة تأهيل القيادات الشابة في ريادة الأعمال.' })) { writeJson('grant_told', true); setTold(true); setOpen(false); } };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Clock light={!solid} />
      <Body onScroll={onScroll}>
        <PhotoHead photo="cert" pos="40% 60%" kicker={t('المنح المدعومة', 'Supported grants')} t={t('مقاعد مدعومة نعلن عنها هنا أولاً', 'Supported seats, announced here first')} />
        <View style={{ padding: 20 }}>
          <Rw g={14}><Cover p={{ level: 'diploma', key: 'leadership', image: '' }} size={84} /><F1><Tag k="go" t={t('قريباً', 'Soon')} style={{ alignSelf: 'flex-start' }} /><T v="h3" style={{ marginTop: 4 }}>{t('منحة تأهيل القيادات الشابة في ريادة الأعمال', 'Young leaders in entrepreneurship grant')}</T></F1></Rw>
          <T c="ink2" style={{ marginTop: 14, marginBottom: 18 }}>{t('تُعلن الشروط وموعد التقديم من إدارة الأكاديمية.', 'The academy announces the conditions and the opening date.')}</T>
          {told ? <Rw g={10} style={{ minHeight: 54, justifyContent: 'center', borderRadius: 16, backgroundColor: c.oks }}><Icon n="bell-ring" s={21} c="ok" /><T f="b" c="ok">{t('سنبلغك عند فتح التقديم', 'We will tell you when it opens')}</T></Rw> : <Btn icon="bell" t={t('أبلغني عند فتح التقديم', 'Tell me when it opens')} loading={busy && !open} onPress={() => (w.ok ? go() : setOpen(true))} />}
          <Btn k="s" glyph="wa" t={t('اسأل عن المنح', 'Ask about grants')} onPress={() => talk(t('مرحباً نبراس، أرغب في الاستفسار عن المنح المدعومة.', 'Hello Nibras, I would like to ask about the supported grants.'))} style={{ marginTop: 10 }} />
        </View>
      </Body>
      <Fly solid={solid} t={t('المنح المدعومة', 'Supported grants')} />
      <Sheet open={open} onClose={() => setOpen(false)} t={t('نبلغك على رقمك', 'We tell you on your number')} foot={<Btn t={t('أبلغني', 'Tell me')} disabled={!w.ok} loading={busy} onPress={go} />}><Cl g={16}><Field label={t('الاسم', 'Name')} value={w.name} onChange={w.setName} /><Phone label={t('رقم الجوال', 'Mobile')} value={w.phone} onChange={w.setPhone} /></Cl></Sheet>
    </View>
  );
}
