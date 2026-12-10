// "Account" for customers and staff: who is signed in, the language, support, and signing out.
import Constants from 'expo-constants';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Card, Muted, Row, Screen, Section, Title } from '@/components/nibras-ui';
import { Brand, Fonts, Radius, Space } from '@/constants/brand';
import { API_URL } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';

const SUPPORT = { whatsapp: '201112220796', email: 'info@nibras-ac.com' };

function Item({ icon, label, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.item, pressed && { opacity: 0.7 }]} accessibilityRole="button">
      <View style={st.itemIcon}><Ionicons name={icon} size={19} color={Brand.primary} /></View>
      <Text style={st.itemText}>{label}</Text>
    </Pressable>
  );
}

export function AccountScreen() {
  const { t, lang, setLang, pick, start } = useI18n();
  const { me, signOut } = useSession();
  const u = me?.user;
  const confirmOut = () => {
    if (typeof window !== 'undefined' && (globalThis as any).document) { signOut(); return; }
    Alert.alert(t('signOut'), '', [{ text: '✕', style: 'cancel' }, { text: t('signOut'), style: 'destructive', onPress: () => signOut() }]);
  };
  const requestDeletion = () => {
    const subject = encodeURIComponent(lang === 'ar' ? 'طلب حذف حساب' : 'Account deletion request');
    const body = encodeURIComponent(`${u?.name || ''}\n${u?.email || ''}`);
    Linking.openURL(`mailto:${SUPPORT.email}?subject=${subject}&body=${body}`);
  };
  return (
    <Screen>
      <Title>{t('account')}</Title>
      <Card tone="brand" style={{ gap: 2 }}>
        <Text style={[st.name, { textAlign: start }]}>{u?.name}</Text>
        <Text style={[st.email, { textAlign: start }]}>{u?.email}</Text>
        {!!u?.roleLabel && <Text style={[st.role, { textAlign: start }]}>{t('role')}: {pick(u.roleLabel.ar, u.roleLabel.en)}</Text>}
      </Card>

      {!u?.isStaff && (
        <Card style={{ paddingVertical: Space.xs, gap: 0 }}>
          <Item icon="card-outline" label={t('payments')} onPress={() => router.push('/payments')} />
          <Item icon="id-card-outline" label={t('profile')} onPress={() => router.push('/profile')} />
          <Item icon="chatbubbles-outline" label={t('complaints')} onPress={() => router.push('/complaints')} />
          <Item icon="newspaper-outline" label={t('articles')} onPress={() => router.push('/articles')} />
          <Item icon="shield-checkmark-outline" label={t('verifyTitle')} onPress={() => router.push('/verify')} />
          <Item icon="call-outline" label={t('contactTitle')} onPress={() => router.push('/contact')} />
        </Card>
      )}

      <Section title={t('language')}>
        <Row>
          {(['ar', 'en'] as const).map((l) => (
            <Pressable key={l} onPress={() => setLang(l)} style={[st.lang, lang === l && st.langOn]} accessibilityRole="button" accessibilityState={{ selected: lang === l }}>
              <Text style={[st.langText, lang === l && st.langTextOn]}>{l === 'ar' ? t('arabic') : t('english')}</Text>
            </Pressable>
          ))}
        </Row>
      </Section>

      <Section title={t('support')}>
        <Card style={{ paddingVertical: Space.xs, gap: 0 }}>
          <Item icon="logo-whatsapp" label={t('whatsappUs')} onPress={() => Linking.openURL(`https://wa.me/${SUPPORT.whatsapp}`)} />
          <Item icon="mail-outline" label={t('emailUs')} onPress={() => Linking.openURL(`mailto:${SUPPORT.email}`)} />
          <Item icon="globe-outline" label={t('website')} onPress={() => WebBrowser.openBrowserAsync(lang === 'ar' ? API_URL : `${API_URL}/en/index.html`)} />
        </Card>
      </Section>

      <Button title={t('signOut')} kind="ghost" onPress={confirmOut} />
      {!u?.isStaff && (
        <View style={{ gap: 4 }}>
          <Pressable onPress={requestDeletion} accessibilityRole="button"><Text style={st.delete}>{t('deleteAccount')}</Text></Pressable>
          <Muted style={{ textAlign: 'center' }}>{t('deleteHint')}</Muted>
        </View>
      )}
      <Muted style={{ textAlign: 'center' }}>{t('version')} {Constants.expoConfig?.version || '1.0.0'}</Muted>
    </Screen>
  );
}

const st = StyleSheet.create({
  name: { fontFamily: Fonts.display, color: Brand.white, fontSize: 21, lineHeight: 30 },
  email: { fontFamily: Fonts.body, color: Brand.onDarkMuted, fontSize: 13.5 },
  role: { fontFamily: Fonts.bodySemi, color: Brand.goldBright, fontSize: 13, marginTop: Space.xs },
  lang: { flex: 1, paddingVertical: 12, borderRadius: Radius.md, borderWidth: 1, borderColor: Brand.border, backgroundColor: Brand.card, alignItems: 'center' },
  langOn: { backgroundColor: Brand.primary, borderColor: Brand.primary },
  langText: { fontFamily: Fonts.bodySemi, color: Brand.primary, fontSize: 15 },
  langTextOn: { color: Brand.white },
  item: { flexDirection: 'row', alignItems: 'center', gap: Space.md, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: Brand.sand },
  itemIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: Brand.primaryLight, alignItems: 'center', justifyContent: 'center' },
  itemText: { fontFamily: Fonts.bodyMedium, color: Brand.ink, fontSize: 15 },
  delete: { fontFamily: Fonts.bodySemi, color: Brand.danger, fontSize: 14, textAlign: 'center', textDecorationLine: 'underline' },
});
