// «بياناتي»: the customer's details as the academy has them (they go on certificates), filling in
// what is missing, and asking to correct what is recorded (the academy reviews each request).
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Loaded, Muted, Pill, Row, Screen, Section } from '@/components/nibras-ui';
import { FormError, FormOk, Input } from '@/components/form';
import { ScreenHeader } from '@/components/screen-header';
import { Brand, Fonts, Radius, Space } from '@/constants/brand';
import { api, pickMessage } from '@/lib/api';
import { useI18n, type TKey } from '@/lib/i18n';
import { useApi } from '@/lib/use-api';

type Profile = {
  customerNo: string;
  account: { email: string; emailVerified: boolean };
  fields: { field: string; value: string; locked: boolean }[];
  pending: { _id: string; changes: { field: string; from?: string; to: string }[]; reason: string; createdAt: string } | null;
  history: { _id: string; status: string; changes: { field: string }[]; decidedAt?: string; note?: string }[];
};

const LTR = ['email', 'phone', 'nameEn', 'nationalId', 'passport', 'birthDate'];

export default function ProfileScreen() {
  const { t, lang, fmtDay, start } = useI18n();
  const state = useApi<Profile>('/api/v2/my/profile');
  const [mode, setMode] = useState<'' | 'request' | 'complete'>('');
  const [field, setField] = useState('');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const label = (f: string) => t(`pf_${f}` as TKey);
  const reset = () => { setMode(''); setField(''); setValue(''); setReason(''); setError(''); };

  const submit = async () => {
    setError('');
    setBusy(true);
    try {
      if (mode === 'complete') await api('/api/v2/my/profile', { method: 'POST', body: { values: { [field]: value }, confirm: true } });
      else await api('/api/v2/my/profile/requests', { method: 'POST', body: { changes: { [field]: value }, reason } });
      setOk(mode === 'complete' ? t('pfSaved') : t('pfRequested'));
      reset();
      state.reload();
    } catch (e: any) {
      setError(pickMessage(e?.message || '', lang));
    } finally {
      setBusy(false);
    }
  };
  const cancelPending = async (id: string) => {
    try { await api(`/api/v2/my/profile/requests/${id}/cancel`, { method: 'POST' }); state.reload(); } catch (e: any) { setError(pickMessage(e?.message || '', lang)); }
  };

  return (
    <Screen onRefresh={state.refresh} refreshing={state.refreshing}>
      <ScreenHeader title={t('profile')} />
      <Loaded state={state}>
        {(d) => (
          <View style={{ gap: Space.lg }}>
            <Muted>{t('pfHint')}</Muted>
            <FormOk text={ok} />
            <Card style={{ gap: 0, paddingVertical: Space.sm }}>
              <Row style={st.row}><Text style={st.k}>{t('pf_customerNo')}</Text><Text style={st.v}>{d.customerNo}</Text></Row>
              {d.fields.map((f) => (
                <Pressable
                  key={f.field}
                  onPress={() => { setOk(''); setField(f.field); setValue(f.value && !['nationalId', 'passport'].includes(f.field) ? f.value : ''); setMode(f.value || f.locked ? 'request' : 'complete'); }}
                  disabled={!!d.pending}
                  style={st.row}
                >
                  <Text style={st.k}>{label(f.field)}</Text>
                  <Text style={[st.v, LTR.includes(f.field) && { writingDirection: 'ltr' }, !f.value && { color: Brand.danger }]} numberOfLines={1}>{f.value || t('pfMissing')}</Text>
                </Pressable>
              ))}
            </Card>
            {!d.pending && <Muted style={{ textAlign: 'center' }}>{t('pfTapToChange')}</Muted>}

            {!!mode && (
              <Card style={{ gap: Space.md }}>
                <Text style={[st.formTitle, { textAlign: start }]}>{mode === 'complete' ? t('pfComplete') : t('pfRequest')}: {label(field)}</Text>
                <Input label={t('pfNewValue')} value={value} onChangeText={setValue} ltr={LTR.includes(field)} placeholder={field === 'birthDate' ? 'YYYY-MM-DD' : undefined} />
                {mode === 'request' && <Input label={t('pfReason')} value={reason} onChangeText={setReason} multiline hint={t('pfReasonHint')} />}
                {mode === 'complete' && <Muted>{t('pfConfirm')}</Muted>}
                <FormError text={error} />
                <Row>
                  <Button title={mode === 'complete' ? t('save') : t('pfSend')} onPress={submit} busy={busy} style={{ flex: 1 }} />
                  <Button title={t('cancel')} kind="ghost" onPress={reset} style={{ flex: 1 }} />
                </Row>
              </Card>
            )}

            {d.pending && (
              <Section title={t('pfPending')}>
                <Card tone="gold" style={{ gap: 6 }}>
                  {d.pending.changes.map((c, i) => <Text key={i} style={[st.pend, { textAlign: start }]}>{label(c.field)}: {c.to}</Text>)}
                  <Muted>{t('pfReason')}: {d.pending.reason}</Muted>
                  <Muted>{fmtDay(d.pending.createdAt)}</Muted>
                  <Button title={t('pfCancelRequest')} kind="ghost" small onPress={() => cancelPending(d.pending!._id)} />
                </Card>
              </Section>
            )}

            {d.history.length > 0 && (
              <Section title={t('pfHistory')}>
                <View style={{ gap: Space.sm }}>
                  {d.history.map((h) => (
                    <Card key={h._id} style={{ gap: 4 }}>
                      <Row style={{ justifyContent: 'space-between' }}>
                        <Text style={st.pend}>{h.changes.map((c) => label(c.field)).join('، ')}</Text>
                        <Pill tone={h.status === 'approved' ? 'ok' : h.status === 'rejected' ? 'danger' : 'muted'}>{t(`pfSt_${h.status}` as TKey)}</Pill>
                      </Row>
                      {!!h.note && <Muted>{h.note}</Muted>}
                    </Card>
                  ))}
                </View>
              </Section>
            )}
          </View>
        )}
      </Loaded>
    </Screen>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Space.md, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: Brand.sand },
  k: { fontFamily: Fonts.body, color: Brand.muted, fontSize: 14 },
  v: { flexShrink: 1, fontFamily: Fonts.bodySemi, color: Brand.ink, fontSize: 14.5 },
  formTitle: { fontFamily: Fonts.displaySemi, color: Brand.primary, fontSize: 17 },
  pend: { fontFamily: Fonts.bodySemi, color: Brand.ink, fontSize: 14.5 },
  chip: { borderRadius: Radius.pill },
});
