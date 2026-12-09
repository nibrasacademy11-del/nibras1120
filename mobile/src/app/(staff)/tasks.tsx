// Follow-ups: the open ones, the overdue first, each with the customer and one-tap contact.
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Empty, ErrorState, Loading, Muted, Pill, Title } from '@/components/nibras-ui';
import { Brand, Fonts, Radius, Space } from '@/constants/brand';
import { useI18n } from '@/lib/i18n';
import { useApi } from '@/lib/use-api';

type Task = {
  _id: string;
  title: string;
  description?: string;
  dueAt?: string;
  priority?: string;
  customer?: { _id: string; customerNo: string; nameAr: string } | null;
  assignee?: { name: string } | null;
};

export default function Tasks() {
  const { t, fmtDate, start, rtl } = useI18n();
  const state = useApi<{ items: Task[]; total: number }>('/api/v2/tasks?limit=100');
  const now = Date.now();
  return (
    <SafeAreaView edges={['top']} style={[st.root, { direction: rtl ? 'rtl' : 'ltr' }]}>
      <View style={{ paddingHorizontal: Space.lg, paddingTop: Space.md }}><Title>{t('tasks')}</Title></View>
      {state.loading && !state.data ? <Loading /> : state.error && !state.data ? (
        <View style={{ padding: Space.lg }}><ErrorState message={state.error} onRetry={state.reload} /></View>
      ) : (
        <FlatList
          data={state.data?.items || []}
          keyExtractor={(x) => x._id}
          contentContainerStyle={{ padding: Space.lg, gap: Space.sm, paddingBottom: Space.xxl }}
          refreshControl={<RefreshControl refreshing={state.refreshing} onRefresh={state.refresh} tintColor={Brand.primary} colors={[Brand.primary]} />}
          ListEmptyComponent={<Empty text={t('noTasks')} />}
          renderItem={({ item: x }) => {
            const late = !!x.dueAt && new Date(x.dueAt).getTime() < now;
            return (
              <View style={[st.card, late && st.late]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[st.due, late && { color: Brand.danger }]}>{x.dueAt ? fmtDate(x.dueAt) : ''}</Text>
                  {late && <Pill tone="danger">{t('overdue')}</Pill>}
                </View>
                <Text style={[st.title, { textAlign: start }]}>{x.title}</Text>
                {!!x.customer && <Muted>{x.customer.nameAr} · {x.customer.customerNo}</Muted>}
                {!!x.description && <Muted numberOfLines={2}>{x.description}</Muted>}
              </View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: Brand.ivory },
  card: { backgroundColor: Brand.card, borderWidth: 1, borderColor: Brand.border, borderRadius: Radius.lg, padding: Space.md, gap: 4 },
  late: { borderColor: '#f0cfc9', borderStartWidth: 4, borderStartColor: Brand.danger },
  due: { fontFamily: Fonts.bodySemi, color: Brand.goldDark, fontSize: 12.5 },
  title: { fontFamily: Fonts.bodySemi, color: Brand.ink, fontSize: 15.5 },
});
