import { router } from 'expo-router';
import { View } from 'react-native';
import { Body, Clock, Fly, Glyph, PARTNERS, Row, Rw, T, Tap, useFly, useTheme } from '@/kit';
import { SELLS } from '@/lib/shop';
import { count } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { openPublic } from '@/lib/web';
import { PhotoHead, Steps } from '@/screens/bits';
import { openUrl } from '@/screens/talk';

const SOCIAL = [['fb', 'https://www.facebook.com/nibars8883', 'فيسبوك'], ['ig', 'https://www.instagram.com/nibars8883', 'إنستجرام'], ['in', 'https://www.linkedin.com/in/nibras-academy-5803a239b', 'لينكدإن'], ['x', 'https://x.com/nibras8883', 'إكس']] as const;
export default function About() {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const { solid, onScroll } = useFly(190);
  const steps: [string, string][] = [[t('تعلّم', 'Learn'), t('مفاهيم التخصص', 'the ideas of the field')], [t('تفاعل', 'Take part'), t('ناقش واسأل', 'discuss and ask')], [t('طبّق', 'Apply'), t('على مواقف من العمل', 'on cases from work')], [t('قيّم', 'Measure'), t('تابع تقدّمك', 'follow your progress')], [t('تطوّر', 'Grow'), t('واصل بناء مهاراتك', 'keep building your skills')]];
  const values: [string, string][] = [[t('التميز', 'Excellence'), t('تجربة عالية القيمة', 'an experience of real value')], [t('الاحترافية', 'Professionalism'), t('مصداقية مع كل متدرب', 'honesty with every trainee')], [t('الابتكار', 'Innovation'), t('أساليب حديثة للتعلم', 'modern ways to learn')], [t('التمكين', 'Empowerment'), t('مهارات تصنع فرصاً', 'skills that open doors')], [t('الأثر', 'Impact'), t('قيمة التعلم فيما تحققه', 'learning is worth what you do with it')], [t('التعلم المستمر', 'Lifelong learning'), t('التطور لا يتوقف', 'growth never stops')]];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Clock light={!solid} />
      <Body onScroll={onScroll}>
        <PhotoHead photo="lead" pos="50% 30%" h={286} kicker={t('عن أكاديمية نبراس', 'About Nibras Academy')} t={t('خبرة تُبنى، وكفاءات تتطور، ومستقبل يبدأ بالمعرفة', 'Experience that builds, people who grow, a future that starts with knowledge')} />
        <View style={{ padding: 20, gap: 30 }}>
          <T size={16} lh={30}>{t('نقدّم دورات ودبلومات وماجستير ودكتوراه مهنية عن بُعد، للموظفين والمهنيين والقيادات وأصحاب الأعمال في المملكة العربية السعودية ودول الخليج.', 'We offer professional courses, diplomas, master and doctorate programs online, for employees, professionals, leaders and business owners in Saudi Arabia and the Gulf.')}</T>
          <View style={{ gap: 22, padding: 20, borderRadius: 22, backgroundColor: c.fld }}>
            <View><T v="h2">{t('رؤيتنا', 'Our vision')}</T><T c="ink2" lh={28} style={{ marginTop: 4 }}>{t('أن نكون منصة رائدة في التدريب والتأهيل المهني، وأن نساهم في بناء كوادر مهنية أكثر جاهزية.', 'To be a leading platform for professional training, and to help build people who are readier for work.')}</T></View>
            <View><T v="h2">{t('رسالتنا', 'Our mission')}</T><T c="ink2" lh={28} style={{ marginTop: 4 }}>{t('تمكين الأفراد والمهنيين بالمعرفة والمهارات والخبرات التطبيقية التي تعزز جاهزيتهم المهنية.', 'To equip people with the knowledge, skills and practical experience that make them ready for their profession.')}</T></View>
          </View>
          <View><T v="h2" style={{ marginBottom: 8 }}>{t('من المعرفة إلى الأثر', 'From knowledge to impact')}</T><Steps items={steps} /></View>
          <View><T v="h2" style={{ marginBottom: 12 }}>{t('قيمنا', 'Our values')}</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -7, rowGap: 18 }}>{values.map(([a, b]) => <View key={a} style={{ width: '50%', paddingHorizontal: 7 }}><View style={{ borderTopWidth: 4, borderColor: c.gold, paddingTop: 9 }}><T f="d" size={16} lh={25}>{a}</T><T size={14} lh={22} c="ink3">{b}</T></View></View>)}</View></View>
          <View>
            <Row icon="badge-check" t={t('جهات الاعتماد والشراكة', 'Accreditation and partners')} s={t(count(PARTNERS.length, ['جهة واحدة', 'جهتان', 'جهات', 'جهة']), `${PARTNERS.length} bodies`)} onPress={() => router.push('/partners' as any)} />
            <Row icon="scroll" t={t('الشروط والسياسات', 'Terms and policies')} onPress={() => router.push('/policy/terms' as any)} />
            <Row icon="phone" t={t('تواصل معنا وفروعنا', 'Contact and branches')} onPress={() => router.push('/contact' as any)} />
            {SELLS ? <Row icon="globe" t={t('زيارة الموقع', 'Visit the website')} s="nibras-ac.com" onPress={() => openPublic(lang === 'en' ? '/en' : '/')} /> : null}
          </View>
          <Rw g={10} style={{ justifyContent: 'center' }}>{SOCIAL.map(([k, url, name]) => <Tap key={k} onPress={() => openUrl(url)} accessibilityRole="link" accessibilityLabel={name} style={{ width: 52, height: 52, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: c.fld }}><Glyph k={k} s={21} c="ink" /></Tap>)}</Rw>
        </View>
      </Body>
      <Fly solid={solid} t={t('عن نبراس', 'About Nibras')} />
    </View>
  );
}
