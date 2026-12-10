// Contact the academy: a message to the team (the same as the website's contact form), or WhatsApp,
// a call or an email straight away.
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Muted, Screen, Section } from '@/components/nibras-ui';
import { FormError, Input } from '@/components/form';
import { ScreenHeader } from '@/components/screen-header';
import { Brand, Fonts, Radius, Space } from '@/constants/brand';
import { api, pickMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';

const ACADEMY = { whatsapp: '201112220796', phone: '+201112220796', email: 'info@nibras-ac.com' };

function Way({ icon, label, onPress, color }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; color: string }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [st.way, pressed && { opacity: 0.8 }]} accessibilityRole="button">
      <Ionicons name={icon} size={22} color={color} />
      <Text style={st.wayT}>{label}</Text>
    </Pressable>
  );
}

export default function Contact() {
  const { t, lang } = useI18n();
  const { me } = useSession();
  const [f, setF] = useState({ name: me?.user.name || '', phone: me?.user.phone || '', email: me?.user.email || '', subject: '', message: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const send = async () => {
    setError('');
    if (!f.name.trim() || !f.phone.trim() || !f.message.trim()) return setError(t('ctFill'));
    setBusy(true);
    try {
      await api('/api/inquiries', { method: 'POST', auth: false, body: { ...f, inquiryType: 'general', lang } });
      setDone(true);
    } catch (e: any) {
      setError(pickMessage(e?.message || '', lang));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen>
      <ScreenHeader title={t('contactTitle')} />
      <View style={st.ways}>
        <Way icon="logo-whatsapp" label={t('whatsapp')} color="#1f9d55" onPress={() => Linking.openURL(`https://wa.me/${ACADEMY.whatsapp}`)} />
        <Way icon="call" label={t('call')} color={Brand.primary} onPress={() => Linking.openURL(`tel:${ACADEMY.phone}`)} />
        <Way icon="mail" label={t('email')} color={Brand.goldDark} onPress={() => Linking.openURL(`mailto:${ACADEMY.email}`)} />
      </View>
      <Section title={t('ctFormTitle')}>
        {done ? (
          <Card tone="gold"><Text style={st.done}>{t('ctDone')}</Text></Card>
        ) : (
          <Card style={{ gap: Space.md }}>
            <Input label={t('rgNameAr')} value={f.name} onChangeText={set('name')} />
            <Input label={t('phone')} value={f.phone} onChangeText={set('phone')} ltr keyboardType="phone-pad" />
            <Input label={t('email')} value={f.email} onChangeText={set('email')} ltr keyboardType="email-address" />
            <Input label={t('ctSubject')} value={f.subject} onChangeText={set('subject')} />
            <Input label={t('ctMessage')} value={f.message} onChangeText={set('message')} multiline />
            <FormError text={error} />
            <Button title={t('ctSend')} onPress={send} busy={busy} />
          </Card>
        )}
      </Section>
      <Muted style={{ textAlign: 'center' }}>{t('ctHours')}</Muted>
    </Screen>
  );
}

const st = StyleSheet.create({
  ways: { flexDirection: 'row', gap: Space.sm },
  way: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: Space.lg, backgroundColor: Brand.card, borderWidth: 1, borderColor: Brand.border, borderRadius: Radius.lg },
  wayT: { fontFamily: Fonts.bodySemi, color: Brand.ink, fontSize: 13.5 },
  done: { fontFamily: Fonts.bodySemi, color: Brand.goldDark, fontSize: 15, textAlign: 'center' },
});
