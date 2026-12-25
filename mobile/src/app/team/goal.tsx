// The person's own goal, and their team's
import { View } from 'react-native';
import { Empty, Page, Q, T } from '@/kit';
import { curName, num } from '@/lib/format';
import { monthText, useDay, type Goal } from '@/lib/team';
import { Bal, GoalBar, H, Two, percent } from '@/screens/team/parts';

export default function MyGoal() {
  const q = useDay();
  const box = (g: Goal, t: string) => (
    <View key={g.id}>
      <Bal t={t} of={g.amount ? [{ currency: g.currency, amount: g.collected }] : `${num(g.reachedCustomers)} عميل`} s={g.amount ? `من ${num(g.amount)} ${curName(g.currency)} · ${num(percent(g))}%` : `من ${num(g.customers)} عميل`}><View style={{ marginTop: 12 }}><GoalBar g={g} light /></View></Bal>
      {g.amount && g.customers ? <Two items={[{ t: 'عملاء جداد', n: num(g.reachedCustomers), s: `من ${num(g.customers)}` }, { t: 'فاضل', n: num(Math.max(0, g.customers - g.reachedCustomers)), s: 'عميل' }]} /> : null}
    </View>
  );
  return (
    <Page t="هدف الشهر" home="/team/today" refresh={q}>
      <Q q={q}>{(d) => { const x = d.target; return x.me || x.teams.length ? <>{x.me ? box(x.me, `هدفك في ${monthText(x.month)}`) : null}{x.teams.length ? <><H t="هدف الفريق" />{x.teams.map((g) => <View key={g.id} style={{ marginBottom: 12 }}>{box(g, g.name)}</View>)}</> : null}<T size={14} c="ink3" style={{ marginTop: 14 }}>المبالغ بتتحسب من الدفعات المؤكدة.</T></> : <Empty icon="target" t="هدف الشهر لسه ما اتحددش" s="أول ما الإدارة تحدده هتلاقيه هنا." />; }}</Q>
    </Page>
  );
}
