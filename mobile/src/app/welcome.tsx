// The first time only: three pages about the academy, then how to start
import { router } from 'expo-router';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Clock, Edge, F1, PHOTO, Pic, Rw, Shade, Sq, T, WINE, WINE_LOW, type PhotoName } from '@/kit';
import { useI18n } from '@/lib/i18n';

const SLIDES: readonly [PhotoName, string, [string, string], [string, string]][] = [
  ['hall', '32% 40%', ['تعلّم وأنت في عملك', 'Learn while you work'], ['أكثر من 70 برنامجاً مهنياً في 21 تخصصاً، من الدورة القصيرة إلى الدكتوراه، وكلها عن بُعد.', 'Over 70 professional programs in 21 fields, from a short course to a doctorate, all online.']],
  ['team', '46% 30%', ['محاضرك وزملاؤك معك', 'Your lecturer and class with you'], ['محاضرات مباشرة ومسجلة، وجدول أسبوعي، وتذكير قبل كل محاضرة.', 'Live and recorded lectures, a weekly timetable and a reminder before each one.']],
  ['cert', '42% 50%', ['شهادة لها رقم تحقق', 'A certificate anyone can check'], ['يتأكد أي صاحب عمل من شهادتك في ثوانٍ، من التطبيق أو من الموقع.', 'Any employer can check it in seconds, in the app or on the website.']],
];

export default function Welcome() {
  const { t } = useI18n();
  const [i, set] = useState(0);
  const { height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const [p, pos, title, text] = SLIDES[i];
  const next = () => (i < 2 ? set(i + 1) : router.replace('/start'));
  return (
    <View style={{ flex: 1, backgroundColor: WINE_LOW }}>
      <Clock light />
      <View style={{ height: Math.min(500, height * 0.57), overflow: 'hidden' }}>
        <Pic src={PHOTO[p]} pos={pos} style={{ width: '100%', height: '100%' }} /><Shade />
      </View>
      <Btn t={t('تخطّي', 'Skip')} sm k="w" onPress={() => router.replace('/start')} style={{ position: 'absolute', top: top + 6, end: 14, backgroundColor: 'rgba(28,8,12,.42)' }} />
      <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: 22, paddingBottom: Math.max(bottom, 16) + 8, ...WINE }}>
        <Edge w={190} />
        <T v="h1" size={29} lh={42} c="#fff">{t(...title)}</T>
        <T size={16.5} lh={30} c="#f3dfd6" style={{ marginTop: 6 }}>{t(...text)}</T>
        <F1 />
        <Rw g={16}>
          <Sq n={3} done={i + 1} big light now={false} style={{ width: 112 }} /><F1 />
          <Btn k="g" t={i < 2 ? t('التالي', 'Next') : t('ابدأ', 'Start')} after="arrow-left" onPress={next} style={{ width: 168 }} />
        </Rw>
      </View>
    </View>
  );
}
