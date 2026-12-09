// All the customer's lectures: the ones coming (with the join button when it is time), then the past ones.
import { StyleSheet, Text, View } from 'react-native';
import { JoinButton, NextLectureCard, useNow } from '@/components/lecture-card';
import { Card, Empty, Loaded, Muted, Pill, Row, Screen, Section, Title } from '@/components/nibras-ui';
import { Brand, Fonts, Space } from '@/constants/brand';
import { useI18n } from '@/lib/i18n';
import { allLectures, nextLecture, stateAt, type Lecture, type MyLectures } from '@/lib/lectures';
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
    </Card>
  );
}

export default function Lectures() {
  const { t } = useI18n();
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
