// The chairman's first screen: what came in, what waits for a decision, and how the months go
import { useState } from 'react';
import { View } from 'react-native';
import { Body, Chip, F1, Hs, Icon, Q, Row, Rw, Sec, T } from '@/kit';
import { addDays, count, curName, money, num, todayKey } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { go, monthNow, monthText, total, type Sum } from '@/lib/team';
import { Hello } from './hello';
import { waitingRows } from './approvals';
import { moveMonth } from './month';
import { Bars, Columns, NeedGrid } from './parts';
import { useWaiting } from './waiting';

type By = Sum & { key?: string; d?: string };
type Insights = {
  money: { collected: Sum[]; collectedPrev: Sum[]; net: Sum[]; overdueNow: Sum[]; lateCustomersNow: number; trend: By[]; trendUnit: 'day' | 'month'; byProgram: By[] };
  sales: { leads: number; conversion: number; byEmployee: { name: string | null; n: number; won: number; collected: Sum[] }[] };
  learning: { byProgram: { key: string; n: number }[] };
};
// First and last day of the chosen period
function period(i: number): [string, string] {
  const t = todayKey(), now = monthNow(), back = (k: number) => moveMonth(now, -k);
  if (i === 1) return [`${back(1)}-01`, addDays(`${now}-01`, -1)];
  return [i === 2 ? `${back(2)}-01` : i === 3 ? `${now.slice(0, 4)}-01-01` : `${now}-01`, t];
}
const PER = ['الشهر ده', 'الشهر اللي فات', '3 شهور', 'السنة دي'];

export function OwnerHome() {
  const [p, setP] = useState(0);
  const [cur, setCur] = useState('');
  const [from, to] = period(p);
  const q = useQuery<Insights>(`/api/v2/insights?from=${from}&to=${to}`, { fresh: 120 });
  // the months, whatever the period is
  const months = useQuery<Insights>(`/api/v2/insights?from=${moveMonth(monthNow(), -5)}-01&to=${todayKey()}`, { fresh: 600 });
  const w = useWaiting();
  const rows = waitingRows(w).slice(0, 3);
  const d = q.data?.money;
  const main = d?.collected[0];
  const was = main ? d?.collectedPrev.find((x) => x.currency === main.currency)?.amount || 0 : 0;
  const up = main && was ? Math.round(((main.amount - was) / was) * 100) : null;
  return (
    <Body refresh={{ refreshing: q.refreshing, refresh: () => { q.refresh(); months.refresh(); w.refresh.refresh(); } }}>
      <Hello>
        <Hs g={8} style={{ marginTop: 16, marginHorizontal: -20 }}>{PER.map((t, i) => <Chip key={t} dark t={t} on={p === i} onPress={() => setP(i)} />)}</Hs>
        <View style={{ marginTop: 16, minHeight: 96 }}>
          <T size={14.5} c="#d9c4b8">المحصّل</T>
          {d ? (d.collected.length ? d.collected : [{ currency: 'SAR', amount: 0 }]).map((x, i) => <T key={x.currency} f="d" size={i ? 21 : 36} lh={i ? 32 : 50} c="#fff">{num(x.amount)}<T f="b" size={15} c="#fff">{' '}{curName(x.currency)}</T></T>) : <T f="d" size={36} lh={50} c="#fff">…</T>}
          {up !== null ? <Rw g={6}><View style={up < 0 ? { transform: [{ scaleY: -1 }] } : null}><Icon n="trending-up" s={18} c="#eac784" /></View><T f="s" size={14} c="#eac784">{up < 0 ? 'أقل' : 'أعلى'} {num(Math.abs(up))}% من الفترة اللي قبلها</T></Rw> : null}
        </View>
      </Hello>
      <Q q={q}>{(x) => (
        <>
          <NeedGrid top={16} items={[
            { n: x.money.net.length ? money(x.money.net[0].amount, x.money.net[0].currency) : '0', t: 'الصافي', onPress: () => go('/team/finance') },
            { n: x.money.overdueNow.length ? money(x.money.overdueNow[0].amount, x.money.overdueNow[0].currency) : '0', t: `متأخرات على ${count(x.money.lateCustomersNow, ['عميل واحد', 'عميلين', 'عملاء', 'عميل'])}`, hot: total(x.money.overdueNow) > 0, onPress: () => go('/team/receivables') },
            { n: num(x.sales.leads), t: 'عميل اتسجّل', onPress: () => go('/team/customers') },
            { n: `${num(Math.round(x.sales.conversion))}%`, t: 'نسبة التحويل', onPress: () => go('/team/customers') },
          ]} />
          <Sec t="محتاج قرارك" more={rows.length ? 'الكل' : undefined} onMore={() => go('/team/approvals')} />
          <View style={{ paddingHorizontal: 20 }}>{rows.length ? rows.map((r) => <Row key={r.key} icon={r.icon} k={r.k} t={r.t} s={r.s} onPress={() => go(r.to)} />) : <T c="ink3">مفيش حاجة مستنية موافقتك.</T>}</View>
          <Months q={months.data?.money} cur={cur} setCur={setCur} />
          {x.sales.byEmployee.length ? <><Sec t="حسب الموظف" /><View style={{ paddingHorizontal: 20 }}><Bars items={[...x.sales.byEmployee].sort((a, b) => b.n - a.n).slice(0, 6).map((e) => ({ t: e.name || 'من غير موظف', v: e.n, s: `${count(e.n, ['عميل', 'عميلين', 'عملاء', 'عميل'])}، سجّل منهم ${num(e.won)}` }))} /></View></> : null}
          {x.learning.byProgram.length ? <><Sec t="أكتر البرامج تسجيلاً" /><View style={{ paddingHorizontal: 20 }}><Bars items={x.learning.byProgram.slice(0, 6).map((e) => ({ t: e.key, v: e.n, s: count(e.n, ['عميل', 'عميلين', 'عملاء', 'عميل']) }))} /></View></> : null}
        </>
      )}</Q>
    </Body>
  );
}
// Collected month by month, one currency at a time: two currencies never share an axis
function Months({ q, cur, setCur }: { q?: Insights['money']; cur: string; setCur: (c: string) => void }) {
  if (!q?.trend.length) return null;
  const all = [...new Set(q.trend.map((x) => x.currency))];
  const at = all.includes(cur) ? cur : q.collected[0]?.currency || all[0];
  const items = Array.from({ length: 6 }, (_, i) => { const key = moveMonth(monthNow(), i - 5); return { t: monthText(key), long: monthText(key), v: q.trend.filter((x) => x.currency === at && (x.d || '').startsWith(key)).reduce((s, x) => s + x.amount, 0) }; });
  return (
    <>
      <Sec t="المحصّل شهر بشهر" />
      <View style={{ paddingHorizontal: 20 }}>
        {all.length > 1 ? <Rw g={8} style={{ marginBottom: 12, flexWrap: 'wrap' }}>{all.map((c) => <Chip key={c} t={curName(c)} on={c === at} onPress={() => setCur(c)} />)}<F1 /></Rw> : null}
        <Columns items={items} unit={curName(at)} />
      </View>
    </>
  );
}
