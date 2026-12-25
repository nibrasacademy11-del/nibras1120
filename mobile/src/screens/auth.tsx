// Pieces the sign-in pages share
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Clock, F1, goBack, Ib, Icon, OX, Rise, T, Tap, useTheme } from '@/kit';
import { useI18n } from '@/lib/i18n';

export function TeamDoor({ dark }: { dark?: boolean }) {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <Tap onPress={() => router.push('/team-login')} style={{ flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 12, paddingHorizontal: 15, borderRadius: 17, backgroundColor: dark ? 'rgba(26,4,8,.5)' : c.ik }}>
      <Icon n="users-round" s={22} c="#eac784" />
      <F1><T f="b" lh={22.5} c="#fff">{t('دخول فريق نبراس', 'Nibras team sign-in')}</T><T size={13.5} lh={19} c="#d9c4b8">{t('للموظفين والإدارة', 'For staff and management')}</T></F1>
      <Icon n="chevron-left" s={20} c="#fff" />
    </Tap>
  );
}

export function AuthPage({ t: title, s, children }: { t: string; s: string; children: ReactNode }) {
  const { c } = useTheme();
  const { t } = useI18n();
  const { top, bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.bg }}>
      <Clock light />
      <View style={{ overflow: 'hidden', backgroundColor: OX, paddingTop: top + 2, paddingHorizontal: 20, paddingBottom: 22 }}>
        <Rise w={112} a="#c8973e" b="rgba(255,255,255,.85)" style={{ position: 'absolute', end: 20, top: top + 4 }} />
        <Ib n="chevron-right" s={26} c="#fff" label={t('رجوع', 'Back')} onPress={() => goBack('/start')} style={{ marginStart: -12 }} />
        <T v="h1" c="#fff" style={{ marginTop: 26 }}>{title}</T>
        <T c="#ecd9cf">{s}</T>
      </View>
      <Body px={20} bottom={bottom + 28} style={{ paddingTop: 24, gap: 18 }}>{children}</Body>
    </KeyboardAvoidingView>
  );
}
