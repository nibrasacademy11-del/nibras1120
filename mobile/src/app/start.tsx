// How to begin: look around, sign in, make an account, or the team's own door
import { router } from 'expo-router';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Btn, Clock, Edge, F1, PHOTO, Pic, Rw, Shade, T, WINE, WINE_LOW } from '@/kit';
import { useI18n } from '@/lib/i18n';
import { writeJson } from '@/lib/kv';
import { TeamDoor } from '@/screens/auth';

export default function Start() {
  const { t, lang, setLang } = useI18n();
  const { height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const enter = () => { writeJson('welcomed', true); router.replace('/home'); };
  return (
    <View style={{ flex: 1, backgroundColor: WINE_LOW }}>
      <Clock light />
      <Body grow bottom={0}>
        <View style={{ height: Math.max(220, Math.min(424, height * 0.5)), overflow: 'hidden' }}>
          <Pic src={PHOTO.walk} pos="44% 16%" style={{ width: '100%', height: '100%' }} /><Shade />
        </View>
        <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: 22, paddingBottom: Math.max(bottom, 16) + 8, ...WINE }}>
          <Edge />
          <T v="h1" c="#fff">{t('كيف تحب أن تبدأ؟', 'How would you like to start?')}</T>
          <T c="#f3dfd6" style={{ marginBottom: 18 }}>{t('يمكنك تصفّح كل البرامج بدون حساب.', 'You can look through every program without an account.')}</T>
          <Btn k="g" t={t('تصفّح البرامج', 'See the programs')} onPress={enter} />
          <Rw g={10} style={{ marginTop: 10 }}>
            <Btn k="w" t={t('تسجيل الدخول', 'Sign in')} onPress={() => router.push('/login')} style={{ flex: 1 }} />
            <Btn k="w" t={t('حساب جديد', 'New account')} onPress={() => router.push('/register')} style={{ flex: 1 }} />
          </Rw>
          <F1 style={{ minHeight: 18 }} />
          <TeamDoor dark />
        </View>
      </Body>
      <Btn t={lang === 'ar' ? 'English' : 'العربية'} sm k="w" onPress={() => setLang(lang === 'ar' ? 'en' : 'ar')} style={{ position: 'absolute', top: top + 6, end: 14, backgroundColor: 'rgba(28,8,12,.42)' }} />
    </View>
  );
}
