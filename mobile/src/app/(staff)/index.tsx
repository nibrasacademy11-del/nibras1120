// "Today" for staff: what needs doing now (follow-ups overdue and due today, customers waiting),
// and for the owner and the assistant the academy's numbers.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, Loaded, Muted, Row, Screen, Section } from '@/components/nibras-ui';
import { Brand, Fonts, Radius, Space } from '@/constants/brand';
import { useI18n, type TKey } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';

type Dashboard = {
  mine?: { customers?: Record<string, number>; tasksOverdue: number; tasksToday: number; accessPending: number; noContact7Days: number };
  academy?: { total: number; newThisMonth: number; unassigned: number; conversionRate: number; customers?: Record<string, number> };
};

function Stat({ n, label, tone = 'plain', onPress }: { n: number | string; label: string; tone?: 'plain' | 'alert' | 'brand'; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [st.stat, tone === 'alert' && st.statAlert, tone === 'brand' && st.statBrand, pressed && { opacity: 0.8 }]}>
      <Text style={[st.statN, tone === 'alert' && { color: Brand.danger }, tone === 'brand' && { color: Brand.goldBright }]}>{n}</Text>
      <Text style={[st.statL, tone === 'brand' && { color: Brand.onDarkMuted }]}>{label}</Text>
    </Pressable>
  );
}

export default function StaffToday() {
  const { t, pick, start } = useI18n();
  const { me } = useSession();
  const state = useApi<Dashboard>('/api/v2/dashboard');
  const first = (me?.user.name || '').trim().split(/\s+/)[0];
  return (
    <Screen onRefresh={state.refresh} refreshing={state.refreshing}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Muted>{t('hello')} 👋 · {me?.user.roleLabel ? pick(me.user.roleLabel.ar, me.user.roleLabel.en) : ''}</Muted>
          <Text style={[st.name, { textAlign: start }]} numberOfLines={1}>{first}</Text>
        </View>
        <Image source={require('@/assets/images/nibras-logo.png')} style={st.logo} contentFit="contain" />
      </Row>
      <Loaded state={state}>
        {(d) => {
          const m = d.mine;
          const mineByStatus = m?.customers || {};
          const myTotal = Object.values(mineByStatus).reduce((a, b) => a + b, 0);
          return (
            <View style={{ gap: Space.lg }}>
              {m && (
                <Section title={t('today')}>
                  <View style={st.grid}>
                    <Stat n={m.tasksOverdue} label={t('overdue')} tone={m.tasksOverdue ? 'alert' : 'plain'} onPress={() => router.push('/tasks')} />
                    <Stat n={m.tasksToday} label={t('dueToday')} onPress={() => router.push('/tasks')} />
                    <Stat n={m.noContact7Days} label={t('noContact7')} tone={m.noContact7Days ? 'alert' : 'plain'} onPress={() => router.push('/customers')} />
                    <Stat n={m.accessPending} label={t('accessPending')} />
                  </View>
                </Section>
              )}
              {m && myTotal > 0 && (
                <Section title={t('myCustomers')}>
                  <Card>
                    {Object.entries(mineByStatus).map(([k, v]) => (
                      <Row key={k} style={{ justifyContent: 'space-between' }}>
                        <Text style={st.row}>{t(`status_${k}` as TKey)}</Text>
                        <Text style={st.rowN}>{v}</Text>
                      </Row>
                    ))}
                  </Card>
                </Section>
              )}
              {d.academy && (
                <Section title={t('academyNumbers')}>
                  <View style={st.grid}>
                    <Stat n={d.academy.total} label={t('totalCustomers')} tone="brand" />
                    <Stat n={d.academy.newThisMonth} label={t('newThisMonth')} />
                    <Stat n={d.academy.unassigned} label={t('unassigned')} tone={d.academy.unassigned ? 'alert' : 'plain'} />
                    <Stat n={`${d.academy.conversionRate}%`} label={t('conversion')} />
                  </View>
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
  name: { fontFamily: Fonts.display, color: Brand.primary, fontSize: 26, lineHeight: 36 },
  logo: { width: 52, height: 52 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.md },
  stat: { flexBasis: '47%', flexGrow: 1, backgroundColor: Brand.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Brand.border, paddingVertical: Space.lg, alignItems: 'center', gap: 2 },
  statAlert: { borderColor: '#f0cfc9', backgroundColor: Brand.dangerLight },
  statBrand: { backgroundColor: Brand.primary, borderColor: Brand.primary },
  statN: { fontFamily: Fonts.bodyBold, fontSize: 26, color: Brand.primary },
  statL: { fontFamily: Fonts.bodyMedium, fontSize: 12.5, color: Brand.muted, textAlign: 'center' },
  row: { fontFamily: Fonts.bodyMedium, color: Brand.ink, fontSize: 14.5 },
  rowN: { fontFamily: Fonts.bodyBold, color: Brand.primary, fontSize: 15 },
});
