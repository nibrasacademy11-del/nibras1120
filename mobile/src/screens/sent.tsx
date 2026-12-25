import { View } from 'react-native';
import { Btn, Icon, Rise, Sheet, T, useTheme } from '@/kit';
import { useI18n } from '@/lib/i18n';

export function Sent({ open, onClose, t: title, s }: { open: boolean; onClose: () => void; t?: string; s?: string }) {
  const { t } = useI18n();
  const { c } = useTheme();
  return (
    <Sheet open={open} onClose={onClose}>
      <View style={{ alignItems: 'center', paddingTop: 6 }}>
        <Rise w={130} a={c.gold} b={c.fld2} />
        <View style={{ width: 92, height: 68, marginTop: -4, marginBottom: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.br, borderBottomStartRadius: 20, borderBottomEndRadius: 20 }}><Icon n="check" s={34} c="#fff" /></View>
        <T v="h2" center>{title || t('وصلت رسالتك', 'Your message has arrived')}</T>
        <T c="ink2" center style={{ marginTop: 4, marginBottom: 18 }}>{s || t('يتواصل معك فريق نبراس على رقمك في أقرب وقت.', 'The Nibras team contacts you on your number soon.')}</T>
        <Btn t={t('تمام', 'OK')} onPress={onClose} style={{ alignSelf: 'stretch' }} />
      </View>
    </Sheet>
  );
}
