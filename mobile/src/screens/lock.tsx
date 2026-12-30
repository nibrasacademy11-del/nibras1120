// Over everything: the fingerprint or face check of this phone, and the notice that a version is
// too old to work with the server.
import * as Application from 'expo-application';
import { useEffect, useState } from 'react';
import { BackHandler, Linking, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Clock, F1, INK, Mark, Rise, Sheet, T } from '@/kit';
import { API_URL } from '@/lib/api';
import { older, useAppConfig } from '@/lib/config';
import { firstName } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';

export function Lock() {
  const { me, unlock, signOut } = useSession();
  const { t } = useI18n();
  const { top, bottom } = useSafeAreaInsets();
  useEffect(() => {
    unlock().catch(() => {});
    const s = BackHandler.addEventListener('hardwareBackPress', () => { BackHandler.exitApp(); return true; });
    return () => s.remove();
  }, [unlock]);
  return (
    <View style={{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, ...INK, paddingTop: top + 40, paddingBottom: Math.max(bottom, 16) + 10, paddingHorizontal: 24, alignItems: 'center' }}>
      <Clock light />
      <F1 />
      <Rise w={120} a="#cf9f52" style={{ marginBottom: 6, alignSelf: 'center' }} />
      <Mark s={128} />
      <T v="h1" c="#fff" center style={{ marginTop: 22 }}>{t(`أهلاً ${firstName(me?.user.name)}`, `Hello ${firstName(me?.user.name)}`)}</T>
      <T c="#dfcdc8" center>{t('التطبيق مقفول ببصمتك.', 'The app is locked with your fingerprint or face.')}</T>
      <F1 />
      <Btn t={t('افتح التطبيق', 'Unlock')} k="g" icon="scan-face" onPress={() => { unlock().catch(() => {}); }} style={{ alignSelf: 'stretch' }} />
      <Btn t={t('ادخل بكلمة المرور', 'Use the password instead')} k="t" color="#f0d29a" onPress={() => { signOut(); }} style={{ marginTop: 8 }} />
    </View>
  );
}

export function OldVersion() {
  const { t } = useI18n();
  const { min, stores } = useAppConfig();
  const [later, setLater] = useState(false);
  const mine = Application.nativeApplicationVersion || '';
  // An iPhone gets new versions from the App Store only; the website's page offers the Android file
  const url = Platform.OS === 'ios' ? stores.ios : stores.android || `${API_URL}/app`;
  return (
    <Sheet open={!!url && !!mine && older(mine, min) && !later} onClose={() => setLater(true)} t={t('نسخة جديدة من التطبيق', 'A new version of the app')} s={t('هذه النسخة قديمة وقد لا تعمل بعض الصفحات فيها.', 'This version is old, and some pages may not work in it.')}>
      <Btn t={t('نزّل النسخة الجديدة', 'Get the new version')} onPress={() => { if (url) Linking.openURL(url); }} />
    </Sheet>
  );
}
