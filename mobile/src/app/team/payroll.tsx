import { Btn, Empty, Page, Q, Row, Tag, T } from '@/kit';
import { count } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { go, monthNow, monthText, nameOf, roleName, useRun, type Sum } from '@/lib/team';
import { moveMonth } from '@/screens/team/month';
import { Amounts, H, Ini } from '@/screens/team/parts';

type Run = { _id: string; month: string; status: string; people: number; totals: any };
export const netOf = (t: any): Sum[] => (Array.isArray(t) ? t : Object.entries(t || {}).map(([currency, v]) => ({ currency, ...(typeof v === 'object' ? (v as object) : { net: v }) }))).map((x: any) => ({ currency: x.currency, amount: x.net ?? x.amount ?? 0 }));
export default function Payroll() {
  const q = useQuery<{ items: Run[] }>('/api/v2/payroll/runs', { fresh: 20 });
  const com = useQuery<{ period: string; items: any[] }>('/api/v2/commissions/overview', { fresh: 60 });
  const { busy, run } = useRun();
  const now = monthNow(), last = moveMonth(now, -1);
  const start = async (month: string) => { const r = await run<{ item: { _id: string } }>(month, '/api/v2/payroll/runs', { body: { month }, touch: ['/api/v2/payroll'] }); if (r) go(`/team/payroll/${r.item._id}`); };
  const due = (com.data?.items || []).filter((x) => x.due || x.approved || x.paid);
  return (
    <Page t="المرتبات والعمولات" home="/team/people" refresh={q}>
      <Q q={q}>{(d) => { const free = [last, now].filter((m) => !d.items.some((x) => x.month === m)); return (
        <>
          <H t="كشوف المرتبات" top={4} />
          {d.items.map((x) => <Row key={x._id} icon="file-text" k={x.status === 'approved' ? 'ok' : 'go'} t={monthText(x.month, true)} s={count(x.people, ['موظف', 'موظفين', 'موظفين', 'موظف'])} end={x.status === 'approved' ? <Amounts l={netOf(x.totals)} /> : <Tag k="go" t="مسودة" />} onPress={() => go(`/team/payroll/${x._id}`)} />)}
          {!d.items.length ? <Empty icon="file-text" t="لسه مفيش كشوف" s="الكشف بيجمع المرتب والعمولة والحضور والسلف لوحده." top={8} /> : null}
          {free.map((m) => <Btn key={m} k="s" icon="plus" t={`اعمل كشف ${monthText(m)}`} onPress={() => start(m)} loading={busy === m} style={{ marginTop: 10 }} />)}
          <H t={`عمولات ${monthText(com.data?.period || now)}`} />
          {due.map((x) => <Row key={x.user + x.currency} lead={<Ini n={nameOf(x)} />} t={nameOf(x)} s={[roleName(x.role), x.due ? 'لسه ما اتعتمدتش' : x.approved ? 'معتمدة' : 'اتصرفت'].join(' · ')} arrow={false} end={<Amounts l={[{ currency: x.currency, amount: x.due + x.approved + x.paid }]} />} />)}
          {com.data && !due.length ? <T c="ink3">لسه مفيش عمولات الشهر ده.</T> : null}
        </>
      ); }}</Q>
    </Page>
  );
}
