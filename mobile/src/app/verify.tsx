// Checking any Nibras certificate by its number, the same as the website's verification page.
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, Muted, Pill, Row, Screen } from '@/components/nibras-ui';
import { FormError, Input } from '@/components/form';
import { ScreenHeader } from '@/components/screen-header';
import { Brand, Fonts, Space } from '@/constants/brand';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

type Cert = { cert_num: string; trainee_name: string; nameEn?: string; program_name?: string; programNameEn?: string; program_type?: string; moduleName?: string; hours?: number; issue_date?: string; status?: string; kind?: string };

export default function Verify() {
  const { t, pick, fmtDay, start } = useI18n();
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(String(params.code || ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cert, setCert] = useState<Cert | null>(null);
  const check = async (value = code) => {
    const c = value.trim().toUpperCase();
    setError('');
    setCert(null);
    if (!c) return setError(t('vfFill'));
    setBusy(true);
    try {
      const r = await api<{ certificate: Cert }>(`/api/certificates/${encodeURIComponent(c)}`, { auth: false });
      setCert(r.certificate);
    } catch (e: any) {
      setError(e?.status === 404 ? t('vfNotFound') : t('offline'));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => { if (params.code) check(String(params.code)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const valid = cert && String(cert.status || '').toLowerCase() === 'valid';
  return (
    <Screen>
      <ScreenHeader title={t('verifyTitle')} />
      <Muted>{t('vfHint')}</Muted>
      <Card style={{ gap: Space.md }}>
        <Input label={t('certNo')} value={code} onChangeText={setCode} ltr placeholder="MT-L2612001" />
        <FormError text={error} />
        <Button title={t('verify')} onPress={() => check()} busy={busy} />
      </Card>
      {cert && (
        <Card style={{ gap: 6, borderColor: valid ? '#c4e2d1' : '#f0cfc9' }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={[st.state, { color: valid ? Brand.success : Brand.danger }]}>{valid ? `✓ ${t('vfValid')}` : t('vfInvalid')}</Text>
            <Pill tone="gold">{cert.cert_num}</Pill>
          </Row>
          <Text style={[st.name, { textAlign: start }]}>{pick(cert.trainee_name, cert.nameEn)}</Text>
          <Text style={[st.prog, { textAlign: start }]}>{cert.kind === 'module' && cert.moduleName ? cert.moduleName : pick(cert.program_name, cert.programNameEn)}</Text>
          {cert.kind === 'module' && <Muted>{pick(cert.program_name, cert.programNameEn)}</Muted>}
          <View style={{ flexDirection: 'row', gap: Space.lg, flexWrap: 'wrap' }}>
            {!!cert.program_type && <Muted>{cert.program_type}</Muted>}
            {!!cert.hours && <Muted>{cert.hours} {t('pgHours')}</Muted>}
            {!!cert.issue_date && <Muted>{t('issued')}: {fmtDay(cert.issue_date)}</Muted>}
          </View>
        </Card>
      )}
    </Screen>
  );
}

const st = StyleSheet.create({
  state: { fontFamily: Fonts.bodyBold, fontSize: 16 },
  name: { fontFamily: Fonts.display, color: Brand.primary, fontSize: 21, lineHeight: 30 },
  prog: { fontFamily: Fonts.bodySemi, color: Brand.ink, fontSize: 15 },
});
