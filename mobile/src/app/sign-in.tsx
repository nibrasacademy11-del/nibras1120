// Sign in: one screen for customers and staff. The account decides what opens next.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/nibras-ui';
import { Brand, Fonts, Radius, Space } from '@/constants/brand';
import { pickMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';

export default function SignIn() {
  const { t, lang, setLang, start, rtl } = useI18n();
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (!email.trim() || !password) { setError(t('fillBoth')); return; }
    setBusy(true);
    setError('');
    try {
      await signIn(email, password);
    } catch (e: any) {
      setError(pickMessage(e?.message || '', lang));
      setBusy(false);
    }
  };

  const input = [st.input, { textAlign: start, writingDirection: rtl ? 'rtl' : 'ltr' } as const];

  return (
    <View style={st.root}>
      <View style={st.hero}>
        <View style={st.archOuter} />
        <View style={st.archInner} />
        <SafeAreaView edges={['top']} style={st.heroInner}>
          <Pressable onPress={() => setLang(lang === 'ar' ? 'en' : 'ar')} style={st.langBtn} accessibilityRole="button">
            <Text style={st.langText}>{lang === 'ar' ? 'English' : 'العربية'}</Text>
          </Pressable>
          <View style={st.logoRing}>
            <Image source={require('@/assets/images/nibras-logo.png')} style={st.logo} contentFit="contain" />
          </View>
          <Text style={st.brand}>{t('academy')}</Text>
          <Text style={st.tagline}>{t('tagline')}</Text>
        </SafeAreaView>
        <View style={st.goldBand} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={[st.form, { direction: rtl ? 'rtl' : 'ltr' }]} keyboardShouldPersistTaps="handled">
          <Text style={[st.title, { textAlign: start }]}>{t('signInTitle')}</Text>
          <Text style={[st.hint, { textAlign: start }]}>{t('signInHint')}</Text>

          <Text style={[st.label, { textAlign: start }]}>{t('email')}</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="username"
            placeholder="name@example.com"
            placeholderTextColor="#a99a91"
            style={[input, { textAlign: 'left', writingDirection: 'ltr' }]}
            returnKeyType="next"
          />
          <Text style={[st.label, { textAlign: start }]}>{t('password')}</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="password"
            textContentType="password"
            style={[input, { textAlign: 'left', writingDirection: 'ltr' }]}
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          {!!error && <Text style={[st.error, { textAlign: start }]}>{error}</Text>}

          <Button title={busy ? t('signingIn') : t('signIn')} onPress={submit} busy={busy} style={{ marginTop: Space.md }} />

          <Pressable onPress={() => router.push('/forgot')} style={st.linkRow}>
            <Text style={st.link}>{t('forgot')}</Text>
          </Pressable>
          <View style={st.divider} />
          <Text style={[st.hint, { textAlign: 'center' }]}>{t('noAccount')}</Text>
          <Button title={t('register')} kind="ghost" onPress={() => router.push('/register')} />
          <View style={st.quick}>
            <Pressable onPress={() => router.push('/catalog')} style={st.quickItem}><Text style={st.quickT}>{t('programs')}</Text></Pressable>
            <Pressable onPress={() => router.push('/verify')} style={st.quickItem}><Text style={st.quickT}>{t('verifyTitle')}</Text></Pressable>
            <Pressable onPress={() => router.push('/contact')} style={st.quickItem}><Text style={st.quickT}>{t('contactTitle')}</Text></Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: Brand.ivory },
  hero: { backgroundColor: Brand.primary, overflow: 'hidden', paddingBottom: Space.xl },
  heroInner: { alignItems: 'center', paddingTop: Space.md },
  archOuter: { position: 'absolute', alignSelf: 'center', top: 40, width: 300, height: 300, borderTopLeftRadius: 150, borderTopRightRadius: 150, borderWidth: 1, borderColor: 'rgba(224,188,114,.28)' },
  archInner: { position: 'absolute', alignSelf: 'center', top: 70, width: 240, height: 240, borderTopLeftRadius: 120, borderTopRightRadius: 120, borderWidth: 1, borderColor: 'rgba(224,188,114,.18)' },
  langBtn: { alignSelf: 'flex-end', marginHorizontal: Space.lg, paddingHorizontal: 14, paddingVertical: 6, borderRadius: Radius.pill, borderWidth: 1, borderColor: 'rgba(224,188,114,.5)' },
  langText: { color: Brand.goldBright, fontFamily: Fonts.bodySemi, fontSize: 13 },
  logoRing: { marginTop: Space.md, width: 108, height: 108, borderRadius: 54, backgroundColor: Brand.white, alignItems: 'center', justifyContent: 'center', borderWidth: 5, borderColor: 'rgba(224,188,114,.45)' },
  logo: { width: 92, height: 92 },
  brand: { marginTop: Space.md, color: Brand.white, fontFamily: Fonts.display, fontSize: 28, lineHeight: 40 },
  tagline: { color: Brand.onDarkMuted, fontFamily: Fonts.body, fontSize: 13, marginTop: 2, paddingHorizontal: Space.xl, textAlign: 'center' },
  goldBand: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: Brand.gold },
  form: { padding: Space.xl, gap: Space.sm, paddingBottom: Space.xxl },
  title: { fontFamily: Fonts.display, color: Brand.primary, fontSize: 24, lineHeight: 34 },
  hint: { fontFamily: Fonts.body, color: Brand.muted, fontSize: 13.5, lineHeight: 21, marginBottom: Space.sm },
  label: { fontFamily: Fonts.bodySemi, color: Brand.primaryDark, fontSize: 14, marginTop: Space.sm },
  input: { backgroundColor: Brand.card, borderWidth: 1, borderColor: Brand.border, borderRadius: Radius.md, paddingHorizontal: Space.lg, paddingVertical: 13, fontFamily: Fonts.body, fontSize: 16, color: Brand.ink },
  error: { color: Brand.danger, fontFamily: Fonts.bodyMedium, fontSize: 13.5, marginTop: Space.xs },
  linkRow: { alignSelf: 'center', paddingVertical: Space.md },
  link: { color: Brand.primary, fontFamily: Fonts.bodySemi, fontSize: 14, textDecorationLine: 'underline' },
  divider: { height: 1, backgroundColor: Brand.border, marginVertical: Space.sm },
  quick: { flexDirection: 'row', gap: Space.sm, marginTop: Space.md },
  quickItem: { flex: 1, paddingVertical: 12, borderRadius: Radius.md, backgroundColor: Brand.goldLight, alignItems: 'center' },
  quickT: { fontFamily: Fonts.bodySemi, color: Brand.goldDark, fontSize: 13 },
});
