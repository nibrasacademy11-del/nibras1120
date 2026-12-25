import { useState } from 'react';
import { View } from 'react-native';
import { Body, Btn, Cl, Clock, Field, Fly, Phone, Seg, T, useFly, useTheme, type IconName } from '@/kit';
import { useI18n } from '@/lib/i18n';
import { useInquiry, useWho } from '@/lib/inquiry';
import { FactRow, PhotoHead } from '@/screens/bits';
import { Sent } from '@/screens/sent';

export default function Business() {
  const { t } = useI18n();
  const { c } = useTheme();
  const { solid, onScroll } = useFly(180);
  const [at, setAt] = useState<'co' | 'tc'>('co');
  const w = useWho();
  const { busy, send } = useInquiry();
  const [org, setOrg] = useState('');
  const [n, setN] = useState('');
  const [need, setNeed] = useState('');
  const [done, setDone] = useState(false);
  const tc = at === 'tc';
  const items: [IconName, string, string][] = tc
    ? [['briefcase-business', t('الحقائب التدريبية', 'Training kits'), t('دليل المدرب، ودليل المتدرب، والعروض', 'Trainer guide, trainee guide, slides')], ['clipboard-check', t('أدوات التقييم', 'Assessment tools'), t('تقيس مستوى المتدربين قبل البرنامج وبعده', 'Measure trainees before and after')], ['pencil-ruler', t('تطوير وتخصيص', 'Development'), t('صياغة وفق هوية المركز وأهدافه', 'Written around your centre’s identity and goals')], ['refresh-cw', t('تحديث المحتوى', 'Updates'), t('مواكبة التغيرات في المجال', 'Kept in step with the field')]]
    : [['search-check', t('تحليل الاحتياجات', 'Needs analysis'), t('نحدد الفجوات والمهارات المستهدفة', 'We find the gaps and the skills to build')], ['pencil-ruler', t('تصميم برامج مخصصة', 'Tailored programs'), t('تلائم بيئة المؤسسة وأهدافها', 'That fit your organisation')], ['calendar-check', t('تنفيذ مرن', 'Flexible delivery'), t('عن بُعد، أو وفق النموذج المتفق عليه', 'Online, or as we agree')], ['chart-column', t('تقارير تدريبية', 'Training reports'), t('تقيس الأثر والمشاركة والتقدم', 'Impact, attendance and progress')]];
  const go = async () => { if (await send({ name: w.name, phone: w.phone, email: w.email, inquiryType: tc ? 'مراكز التدريب' : 'تدريب الشركات', subject: `${tc ? 'طلب محتوى' : 'طلب عرض'}: ${org.trim()}`, message: `${tc ? 'المركز' : 'المؤسسة'}: ${org.trim()}\n${tc ? 'مجال البرنامج' : 'عدد المتدربين'}: ${n.trim() || 'غير محدد'}\n${need.trim()}` })) { setOrg(''); setN(''); setNeed(''); setDone(true); } };
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Clock light={!solid} />
      <Body onScroll={onScroll}>
        <PhotoHead photo={tc ? 'team' : 'board'} pos={tc ? '50% 34%' : '70% 26%'} kicker={t('نبراس للأعمال', 'Nibras for business')} t={tc ? t('محتوى وأدوات لمركزك التدريبي', 'Content and tools for your training centre') : t('تدريب يبدأ من احتياج مؤسستك', 'Training that starts from what your organisation needs')} />
        <View style={{ paddingHorizontal: 20, paddingTop: 18 }}>
          <Seg at={at} onPick={setAt} items={[{ k: 'co', t: t('الشركات', 'Companies') }, { k: 'tc', t: t('مراكز التدريب', 'Training centres') }]} />
          <T v="h2" style={{ marginTop: 26, marginBottom: 4 }}>{tc ? t('ماذا نقدّم', 'What we offer') : t('كيف نعمل', 'How we work')}</T>
          {items.map(([i, a, b]) => <FactRow key={a} icon={i} t={a} s={b} />)}
          <T v="h2" style={{ marginTop: 30, marginBottom: 14 }}>{tc ? t('اطلب محتوى لمركزك', 'Ask for content') : t('اطلب عرضاً لفريقك', 'Ask for an offer')}</T>
          <Cl g={18}>
            <Field label={tc ? t('اسم المركز', 'Centre’s name') : t('اسم المؤسسة', 'Organisation')} value={org} onChange={setOrg} />
            <Field label={t('اسم المسؤول', 'Contact person')} value={w.name} onChange={w.setName} />
            <Phone label={t('رقم الجوال', 'Mobile')} value={w.phone} onChange={w.setPhone} />
            <Field label={tc ? t('مجال البرنامج', 'Field of the program') : t('عدد المتدربين', 'Number of trainees')} value={n} onChange={setN} placeholder={tc ? t('مثال: السلامة المهنية', 'For example: work safety') : t('مثال: 25', 'For example: 25')} keyboardType={tc ? undefined : 'number-pad'} />
            <Field label={t('ما الذي تحتاجه؟', 'What do you need?')} lines={4} value={need} onChange={setNeed} />
            <Btn t={t('أرسل الطلب', 'Send the request')} disabled={!org.trim() || !w.ok || need.trim().length < 3} loading={busy} onPress={go} />
          </Cl>
        </View>
      </Body>
      <Fly solid={solid} t={t('نبراس للأعمال', 'Nibras for business')} />
      <Sent open={done} onClose={() => setDone(false)} t={t('وصل طلبك', 'Your request arrived')} />
    </View>
  );
}
