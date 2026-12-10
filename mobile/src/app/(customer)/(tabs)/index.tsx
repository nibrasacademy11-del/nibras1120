// The customer's home: the next lecture first, then the programs and how far along they are.
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { NextLectureCard, useNow } from '@/components/lecture-card';
import { Card, Empty, Loaded, Muted, ProgressBar, Row, Screen, Section } from '@/components/nibras-ui';
import { Brand, Fonts, Space } from '@/constants/brand';
import { useI18n } from '@/lib/i18n';
import { allLectures, nextLecture, type MyLectures } from '@/lib/lectures';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';

type Enrollment = {
  _id: string;
  programTitleAr: string;
  programTitleEn?: string;
  status: string;
  cohort?: { nameAr?: string; schedule?: string };
  progress?: { percent: number; done: number; total: number };
};

export default function CustomerHome() {
  const { t, pick, start } = useI18n();
  const { me } = useSession();
  const lectures = useApi<MyLectures>('/api/v2/my/lectures');
  const enrollments = useApi<{ items: Enrollment[] }>('/api/v2/my/enrollments');
  const now = useNow();
  const refreshing = lectures.refreshing || enrollments.refreshing;
  const refresh = () => { lectures.refresh(); enrollments.refresh(); };
  const first = (me?.user.name || '').trim().split(/\s+/)[0];

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Muted>{t('hello')} 👋</Muted>
          <Text style={[st.name, { textAlign: start }]} numberOfLines={1}>{first}</Text>
        </View>
        <Image source={require('@/assets/images/nibras-logo.png')} style={st.logo} contentFit="contain" />
      </Row>

      <Loaded state={lectures}>
        {(d) => <NextLectureCard lecture={nextLecture(allLectures(d), now)} />}
      </Loaded>

      <Section title={t('myPrograms')}>
        <Loaded state={enrollments}>
          {(d) => (d.items.length === 0 ? <Empty text={t('noPrograms')} /> : (
            <View style={{ gap: Space.md }}>
              {d.items.map((e) => {
                const p = e.progress?.percent ?? 0;
                return (
                  <Card key={e._id}>
                    <Text style={[st.program, { textAlign: start }]}>{pick(e.programTitleAr, e.programTitleEn)}</Text>
                    {!!e.cohort?.schedule && <Muted>{e.cohort.schedule}</Muted>}
                    <Row style={{ justifyContent: 'space-between', marginTop: Space.xs }}>
                      <Muted>{t('progress')}</Muted>
                      <Text style={st.percent}>{p}%</Text>
                    </Row>
                    <ProgressBar percent={p} />
                  </Card>
                );
              })}
            </View>
          ))}
        </Loaded>
      </Section>
    </Screen>
  );
}

const st = StyleSheet.create({
  name: { fontFamily: Fonts.display, color: Brand.primary, fontSize: 26, lineHeight: 36 },
  logo: { width: 52, height: 52 },
  program: { fontFamily: Fonts.displaySemi, color: Brand.primaryDark, fontSize: 17, lineHeight: 26 },
  percent: { fontFamily: Fonts.bodyBold, color: Brand.goldDark, fontSize: 14 },
});
