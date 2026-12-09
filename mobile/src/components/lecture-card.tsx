// The next lecture, big and clear: when, a countdown, and the join button when it is time.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, Pill, Row } from '@/components/nibras-ui';
import { Brand, Fonts, Radius, Space } from '@/constants/brand';
import { pickMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { countdown, joinLecture, stateAt, type Lecture } from '@/lib/lectures';

export function useNow(everyMs = 30_000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

export function JoinButton({ lecture, light }: { lecture: Lecture; light?: boolean }) {
  const { t, lang } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [passcode, setPasscode] = useState('');
  if (!lecture.hasLink) return <Text style={[st.note, light && { color: Brand.onDarkMuted }]}>{t('noLink')}</Text>;
  const join = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await joinLecture(lecture._id);
      if (r.passcode) setPasscode(r.passcode);
    } catch (e: any) {
      setError(pickMessage(e?.message || '', lang));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: Space.sm }}>
      <Button title={busy ? t('joining') : `▶  ${t('join')}`} kind={light ? 'gold' : 'primary'} onPress={join} busy={busy} />
      {!!passcode && <Text style={[st.note, light && { color: Brand.onDark }]}>{t('passcode')}: <Text style={st.code} selectable>{passcode}</Text></Text>}
      {!!error && <Text style={[st.note, { color: light ? '#ffd1cc' : Brand.danger }]}>{error}</Text>}
    </View>
  );
}

export function NextLectureCard({ lecture }: { lecture: Lecture | null }) {
  const { t, pick, fmtDate, start } = useI18n();
  const now = useNow();
  if (!lecture) {
    return (
      <Card>
        <Text style={[st.kicker, { color: Brand.goldDark, textAlign: start }]}>{t('nextLecture')}</Text>
        <Text style={[st.empty, { textAlign: start }]}>{t('noLecture')}</Text>
      </Card>
    );
  }
  const state = stateAt(lecture, now);
  const c = countdown(lecture.startsAt, now);
  return (
    <Card tone="brand" style={st.hero}>
      <View style={st.arch} />
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={st.kicker}>{t('nextLecture')}</Text>
        {state === 'open' && <Pill tone="gold">● {t('liveNow')}</Pill>}
      </Row>
      <Text style={[st.title, { textAlign: start }]}>{pick(lecture.titleAr, lecture.titleEn)}</Text>
      {!!lecture.programTitle && <Text style={[st.sub, { textAlign: start }]}>{pick(lecture.programTitle.ar, lecture.programTitle.en)}</Text>}
      <Text style={[st.when, { textAlign: start }]}>{fmtDate(lecture.startsAt)} · {lecture.durationMin} {t('minutesShort')}</Text>
      {state === 'upcoming' && (
        <Row gap={Space.sm} style={{ marginVertical: Space.sm }}>
          {c.d > 0 && <Unit n={c.d} label={t('days')} />}
          {(c.d > 0 || c.h > 0) && <Unit n={c.h} label={t('hours')} />}
          <Unit n={c.m} label={t('minutes')} />
        </Row>
      )}
      {state === 'open' && <JoinButton lecture={lecture} light />}
    </Card>
  );
}

function Unit({ n, label }: { n: number; label: string }) {
  return (
    <View style={st.unit}>
      <Text style={st.unitN}>{n}</Text>
      <Text style={st.unitL}>{label}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  hero: { overflow: 'hidden', gap: Space.xs },
  arch: { position: 'absolute', end: -60, top: -40, width: 200, height: 200, borderRadius: 100, borderWidth: 1, borderColor: 'rgba(224,188,114,.25)' },
  kicker: { fontFamily: Fonts.bodySemi, color: Brand.goldBright, fontSize: 13 },
  title: { fontFamily: Fonts.display, color: Brand.white, fontSize: 22, lineHeight: 32 },
  sub: { fontFamily: Fonts.body, color: Brand.onDarkMuted, fontSize: 13 },
  when: { fontFamily: Fonts.bodyMedium, color: Brand.onDark, fontSize: 14, marginTop: 2 },
  unit: { backgroundColor: 'rgba(255,255,255,.08)', borderColor: 'rgba(224,188,114,.35)', borderWidth: 1, borderRadius: Radius.md, paddingVertical: 8, minWidth: 70, alignItems: 'center' },
  unitN: { fontFamily: Fonts.bodyBold, color: Brand.goldBright, fontSize: 22 },
  unitL: { fontFamily: Fonts.body, color: Brand.onDarkMuted, fontSize: 11.5 },
  note: { fontFamily: Fonts.body, color: Brand.muted, fontSize: 13 },
  code: { fontFamily: Fonts.bodyBold, letterSpacing: 1 },
  empty: { fontFamily: Fonts.body, color: Brand.muted, fontSize: 14 },
});
