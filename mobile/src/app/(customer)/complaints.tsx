// Complaints and requests to the academy: send one, follow its replies and status, and rate the
// service once it is solved.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Empty, Loaded, Muted, Pill, Row, Screen, Section } from '@/components/nibras-ui';
import { FormError, Input } from '@/components/form';
import { ScreenHeader } from '@/components/screen-header';
import { Brand, Fonts, Space } from '@/constants/brand';
import { api, pickMessage } from '@/lib/api';
import { useI18n, type TKey } from '@/lib/i18n';
import { useApi } from '@/lib/use-api';

type Complaint = { _id: string; complaintNo: string; subject: string; description?: string; status: string; resolution?: string; createdAt: string; updates?: { at: string; byName?: string; note?: string; status?: string; internal?: boolean }[] };

const TONE: Record<string, 'ok' | 'gold' | 'muted' | 'danger'> = { open: 'gold', in_progress: 'gold', resolved: 'ok', closed: 'muted' };

function Stars({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <Row style={{ justifyContent: 'center' }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable key={n} onPress={() => onChange(n)} accessibilityRole="button" accessibilityLabel={`${n}`} hitSlop={6}>
          <Text style={{ fontSize: 30, color: n <= value ? Brand.gold : Brand.border }}>★</Text>
        </Pressable>
      ))}
    </Row>
  );
}

function RateBox({ c, onDone }: { c: Complaint; onDone: () => void }) {
  const { t, lang } = useI18n();
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const send = async () => {
    try { await api('/api/v2/my/ratings', { method: 'POST', body: { kind: 'complaint', complaint: c._id, score, comment } }); onDone(); } catch (e: any) { setError(pickMessage(e?.message || '', lang)); }
  };
  return (
    <View style={{ gap: Space.sm, marginTop: Space.sm }}>
      <Muted style={{ textAlign: 'center' }}>{t('cpRate')}</Muted>
      <Stars value={score} onChange={setScore} />
      {score > 0 && <Input label={t('cpComment')} value={comment} onChangeText={setComment} />}
      <FormError text={error} />
      {score > 0 && <Button title={t('cpRateSend')} small onPress={send} />}
    </View>
  );
}

export default function Complaints() {
  const { t, lang, fmtDay, start } = useI18n();
  const state = useApi<{ items: Complaint[] }>('/api/v2/complaints');
  const ratings = useApi<{ items: { complaint?: string }[] }>('/api/v2/my/ratings');
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const rated = new Set((ratings.data?.items || []).map((r) => String(r.complaint || '')));
  const send = async () => {
    setError('');
    if (!subject.trim() || !description.trim()) return setError(t('cpFill'));
    setBusy(true);
    try {
      await api('/api/v2/complaints', { method: 'POST', body: { subject, description, category: 'other' } });
      setOpen(false); setSubject(''); setDescription('');
      state.reload();
    } catch (e: any) {
      setError(pickMessage(e?.message || '', lang));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen onRefresh={() => { state.refresh(); ratings.refresh(); }} refreshing={state.refreshing}>
      <ScreenHeader title={t('complaints')} />
      {open ? (
        <Card style={{ gap: Space.md }}>
          <Input label={t('ctSubject')} value={subject} onChangeText={setSubject} />
          <Input label={t('cpDetails')} value={description} onChangeText={setDescription} multiline />
          <FormError text={error} />
          <Row>
            <Button title={t('cpSend')} onPress={send} busy={busy} style={{ flex: 1 }} />
            <Button title={t('cancel')} kind="ghost" onPress={() => setOpen(false)} style={{ flex: 1 }} />
          </Row>
        </Card>
      ) : <Button title={`+ ${t('cpNew')}`} onPress={() => setOpen(true)} />}
      <Loaded state={state}>
        {(d) => (d.items.length === 0 ? <Empty text={t('cpNone')} /> : (
          <Section title={t('cpMine')}>
            <View style={{ gap: Space.sm }}>
              {d.items.map((c) => (
                <Card key={c._id} style={{ gap: 4 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text style={st.no}>{c.complaintNo}</Text>
                    <Pill tone={TONE[c.status] || 'muted'}>{t(`cpSt_${c.status}` as TKey)}</Pill>
                  </Row>
                  <Text style={[st.subject, { textAlign: start }]}>{c.subject}</Text>
                  <Muted>{fmtDay(c.createdAt)}</Muted>
                  {(c.updates || []).filter((u) => !u.internal && u.note && u.note !== 'Created').map((u, i) => (
                    <View key={i} style={st.update}>
                      <Text style={[st.upBy, { textAlign: start }]}>{u.byName || t('academy')} · {fmtDay(u.at)}</Text>
                      <Text style={[st.upNote, { textAlign: start }]}>{u.note}</Text>
                    </View>
                  ))}
                  {!!c.resolution && <Text style={[st.resolution, { textAlign: start }]}>{c.resolution}</Text>}
                  {['resolved', 'closed'].includes(c.status) && !rated.has(String(c._id)) && <RateBox c={c} onDone={() => ratings.reload()} />}
                </Card>
              ))}
            </View>
          </Section>
        ))}
      </Loaded>
    </Screen>
  );
}

const st = StyleSheet.create({
  no: { fontFamily: Fonts.bodyMedium, color: Brand.muted, fontSize: 12.5 },
  subject: { fontFamily: Fonts.bodySemi, color: Brand.ink, fontSize: 15.5 },
  update: { backgroundColor: Brand.sand, borderRadius: 12, padding: Space.sm, marginTop: 4 },
  upBy: { fontFamily: Fonts.bodySemi, color: Brand.goldDark, fontSize: 12 },
  upNote: { fontFamily: Fonts.body, color: Brand.text, fontSize: 14 },
  resolution: { fontFamily: Fonts.bodySemi, color: Brand.success, fontSize: 14, marginTop: 4 },
});
