// All the customer's lectures: the ones coming (with the join button when it is time), then the past ones.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { JoinButton, NextLectureCard, useNow } from '@/components/lecture-card';
import { Button, Card, Empty, Loaded, Muted, Pill, Row, Screen, Section, Title } from '@/components/nibras-ui';
import { Brand, Fonts, Space } from '@/constants/brand';
import { useI18n } from '@/lib/i18n';
import { api, pickMessage } from '@/lib/api';
import { allLectures, nextLecture, openRecording, stateAt, type Lecture, type MyLectures } from '@/lib/lectures';
import { useApi } from '@/lib/use-api';

function LectureRow({ l, now }: { l: Lecture; now: number }) {
  const { t, pick, fmtDate, start } = useI18n();
  const state = stateAt(l, now);
  return (
    <Card style={{ gap: 6 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={st.when}>{fmtDate(l.startsAt)}</Text>
        {state === 'cancelled' && <Pill tone="danger">{t('cancelled')}</Pill>}
        {state === 'ended' && <Pill>{t('ended')}</Pill>}
        {state === 'open' && <Pill tone="gold">● {t('liveNow')}</Pill>}
      </Row>
      <Text style={[st.title, { textAlign: start }]}>{pick(l.titleAr, l.titleEn)}</Text>
      {!!l.groupName && <Muted>{l.groupName} · {l.durationMin} {t('minutesShort')}</Muted>}
      {state === 'open' && <View style={{ marginTop: Space.xs }}><JoinButton lecture={l} /></View>}
      {state === 'ended' && <Ended l={l} />}
    </Card>
  );
}

// A past lecture: its recordings, and a rating (counts only for those who attended)
function Ended({ l }: { l: Lecture }) {
  const { t, lang } = useI18n();
  const [score, setScore] = useState(0);
  const [msg, setMsg] = useState('');
  const rate = async (n: number) => {
    setScore(n);
    setMsg('');
    try { await api(`/api/v2/my/lectures/${l._id}/rating`, { method: 'POST', body: { score: n } }); setMsg(t('lcRated')); } catch (e: any) { setMsg(pickMessage(e?.message || '', lang)); }
  };
  const play = async (rid: string) => {
    try { await openRecording(l._id, rid); } catch (e: any) { setMsg(pickMessage(e?.message || '', lang)); }
  };
  return (
    <View style={{ gap: 6, marginTop: 4 }}>
      {(l.recordings || []).map((r, i) => <Button key={r._id} title={`▶  ${t('lcRecording')}${(l.recordings || []).length > 1 ? ` ${i + 1}` : ''}`} kind="ghost" small onPress={() => play(r._id)} />)}
      <Row style={{ justifyContent: 'space-between' }}>
        <Muted>{t('lcRate')}</Muted>
        <Row gap={2}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} onPress={() => rate(n)} hitSlop={4} accessibilityRole="button" accessibilityLabel={`${n}`}>
              <Text style={{ fontSize: 22, color: n <= score ? Brand.gold : Brand.border }}>★</Text>
            </Pressable>
          ))}
        </Row>
      </Row>
      {!!msg && <Muted>{msg}</Muted>}
    </View>
  );
}

export default function Lectures() {
  const { t, pick } = useI18n();
  const state = useApi<MyLectures>('/api/v2/my/lectures');
  const now = useNow();
  return (
    <Screen onRefresh={state.refresh} refreshing={state.refreshing}>
      <Title>{t('lectures')}</Title>
      <Loaded state={state}>
        {(d) => {
          const list = allLectures(d);
          if (!list.length) return <Empty text={t('noLecture')} />;
          const featured = nextLecture(list, now);
          const coming = list.filter((l) => l !== featured && ['upcoming', 'open'].includes(stateAt(l, now)));
          const past = list.filter((l) => ['ended', 'cancelled'].includes(stateAt(l, now))).reverse();
          return (
            <View style={{ gap: Space.lg }}>
              <NextLectureCard lecture={featured} />
              {(d.programs || []).some((p) => p.modules.some((m) => m.quiz)) && (
                <Section title={t('quiz')}>
                  <View style={{ gap: Space.sm }}>
                    {(d.programs || []).flatMap((p) => p.modules.filter((m) => m.quiz).map((m) => (
                      <Card key={m.module} style={{ gap: 4 }}>
                        <Text style={st.title}>{pick(m.titleAr, m.titleEn)}</Text>
                        <Muted>{pick(p.titleAr, p.titleEn)}{m.quiz && m.quiz.best !== null ? ` · ${t('qzBest')}: ${m.quiz.best}%` : ''}</Muted>
                        <Button title={t('qzStart')} small kind="gold" onPress={() => router.push({ pathname: '/quiz', params: { id: m.module, title: pick(m.titleAr, m.titleEn) } })} />
                      </Card>
                    )))}
                  </View>
                </Section>
              )}
              {coming.length > 0 && (
                <Section title={t('upcoming')}>
                  <View style={{ gap: Space.sm }}>{coming.map((l) => <LectureRow key={l._id} l={l} now={now} />)}</View>
                </Section>
              )}
              {past.length > 0 && (
                <Section title={t('past')}>
                  <View style={{ gap: Space.sm }}>{past.map((l) => <LectureRow key={l._id} l={l} now={now} />)}</View>
                </Section>
              )}
            </View>
          );
        }}
      </Loaded>
    </Screen>
  );
}

const st = StyleSheet.create({
  when: { fontFamily: Fonts.bodySemi, color: Brand.goldDark, fontSize: 13 },
  title: { fontFamily: Fonts.displaySemi, color: Brand.primaryDark, fontSize: 16.5, lineHeight: 25 },
});
