// The customer's certificates: verify on the public page, or share the verification link.
import * as WebBrowser from 'expo-web-browser';
import { Share, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Empty, Loaded, Muted, Pill, Row, Screen, Title } from '@/components/nibras-ui';
import { Brand, Fonts, Space } from '@/constants/brand';
import { API_URL } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useApi } from '@/lib/use-api';
import { openSignedIn } from '@/lib/web';

type Cert = {
  _id: string;
  cert_num: string;
  kind?: 'module' | 'program' | 'legacy';
  program_name?: string;
  programNameEn?: string;
  moduleName?: string;
  moduleNameEn?: string;
  issue_date?: string;
  issuedAt?: string;
  hours?: number;
  status?: string;
};

export default function Certificates() {
  const { t, pick, fmtDay, lang, start } = useI18n();
  const state = useApi<{ items: Cert[] }>('/api/v2/my/certificates');
  const verifyUrl = (c: Cert) => `${API_URL}/pages/${lang}/verify.html?code=${encodeURIComponent(c.cert_num)}`;
  return (
    <Screen onRefresh={state.refresh} refreshing={state.refreshing}>
      <Title>{t('certificates')}</Title>
      <Loaded state={state}>
        {(d) => (d.items.length === 0 ? <Empty text={t('noCerts')} /> : (
          <View style={{ gap: Space.md }}>
            {d.items.map((c) => (
              <Card key={c._id} style={st.card}>
                <View style={st.ribbon} />
                <Pill tone="gold">{c.kind === 'module' ? t('moduleCert') : c.kind === 'program' ? t('programCert') : t('cert')}</Pill>
                <Text style={[st.name, { textAlign: start }]}>{c.kind === 'module' ? pick(c.moduleName, c.moduleNameEn) : pick(c.program_name, c.programNameEn)}</Text>
                {c.kind === 'module' && <Muted>{pick(c.program_name, c.programNameEn)}</Muted>}
                <Row style={{ justifyContent: 'space-between', marginTop: Space.xs }}>
                  <Muted>{t('certNo')}</Muted>
                  <Text style={st.num} selectable>{c.cert_num}</Text>
                </Row>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Muted>{t('issued')}</Muted>
                  <Text style={st.val}>{fmtDay(c.issuedAt || c.issue_date)}</Text>
                </Row>
                {c.kind !== 'legacy' && <Button title={t('crPdf')} kind="gold" small style={{ marginTop: Space.sm }} onPress={() => openSignedIn(`/pages/${lang}/certificate.html?id=${encodeURIComponent(c._id)}`)} />}
                <Row style={{ marginTop: Space.xs }}>
                  <Button title={t('verify')} small kind="ghost" style={{ flex: 1 }} onPress={() => WebBrowser.openBrowserAsync(verifyUrl(c))} />
                  <Button title={t('share')} small style={{ flex: 1 }} onPress={() => Share.share({ message: `${t('shareText')}\n${verifyUrl(c)}` })} />
                </Row>
              </Card>
            ))}
          </View>
        ))}
      </Loaded>
    </Screen>
  );
}

const st = StyleSheet.create({
  card: { overflow: 'hidden' },
  ribbon: { position: 'absolute', top: 0, start: 0, end: 0, height: 4, backgroundColor: Brand.gold },
  name: { fontFamily: Fonts.display, color: Brand.primary, fontSize: 19, lineHeight: 28 },
  num: { fontFamily: Fonts.bodyBold, color: Brand.ink, fontSize: 14, letterSpacing: 0.5 },
  val: { fontFamily: Fonts.bodyMedium, color: Brand.ink, fontSize: 14 },
});
