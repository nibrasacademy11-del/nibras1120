import { Image, View } from 'react-native';
import { PARTNERS, T } from '@/kit';
import { useI18n } from '@/lib/i18n';

const GROUPS: [string, string, string[]][] = [
  ['جهات أكاديمية', 'Academic bodies', ['pennsylvania', 'birmingham-college']],
  ['جهات حكومية', 'Government bodies', ['ajman-tourism', 'ajman-free-zone', 'egypt-trade-industry', 'egypt-gafi']],
  ['جهات التصديق', 'Attestation', ['uae-mofa', 'egypt-mofa', 'apostille']],
  ['معايير الجودة', 'Quality standards', ['iso-29993', 'iso-21001', 'iso-9001', 'egac', 'iaf']],
];
export function PartnersGrid() {
  const { t } = useI18n();
  return (
    <>
      {GROUPS.map(([ar, en, keys]) => (
        <View key={en}>
          <T v="h3" style={{ marginTop: 24, marginBottom: 10 }}>{t(ar, en)}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5, rowGap: 14 }}>
            {keys.map((k) => { const p = PARTNERS.find((x) => x.key === k); return p ? (
              <View key={k} style={{ width: '33.33%', paddingHorizontal: 5 }}>
                <View style={{ height: 88, borderRadius: 15, borderWidth: 1.5, borderColor: '#ece5da', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Image source={p.src} resizeMode="contain" style={{ width: 80, height: 62 }} /></View>
                <T f="b" size={13.5} lh={20} center style={{ marginTop: 7 }}>{t(p.ar, p.en)}</T>
              </View>
            ) : null; })}
          </View>
        </View>
      ))}
    </>
  );
}
