// The certificate as it looks on paper, drawn with the person's name on the academy's template
import { Text, View } from 'react-native';
import { Pic } from '@/kit';
import { ltr } from '@/lib/format';
import { useI18n } from '@/lib/i18n';

export function CertPaper({ name, program, w = 230, sample }: { name: string; program: string; w?: number; sample?: boolean }) {
  const { t } = useI18n();
  const k = w / 380, h = (w * 1075) / 760;
  const line = { position: 'absolute', start: 14, end: 14, textAlign: 'center', color: '#1c1013' } as const;
  return (
    <View accessible accessibilityLabel={`${name}، ${program}`} style={{ width: w, height: h, backgroundColor: '#fff', overflow: 'hidden', boxShadow: '0 16px 34px -18px rgba(44,3,10,.5)' }}>
      <Pic src={require('../../assets/photos/tpl.webp')} style={{ width: w, height: h }} />
      <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={[line, { top: h * 0.394, fontSize: 19 * k * 1.15, fontFamily: 'Alexandria_600SemiBold' }]}>{ltr(name)}</Text>
      <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={[line, { top: h * 0.5, fontSize: 13 * k * 1.1, lineHeight: 26 * k, fontFamily: 'Cairo_700Bold' }]}>{program}</Text>
      {sample ? <Text allowFontScaling={false} style={{ position: 'absolute', top: h * 0.58, start: 0, end: 0, textAlign: 'center', fontSize: 46 * k, fontFamily: 'Cairo_800ExtraBold', color: 'rgba(90,2,14,.13)', transform: [{ rotate: '-16deg' }] }}>{t('نموذج', 'Sample')}</Text> : null}
    </View>
  );
}
