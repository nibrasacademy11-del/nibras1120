// The person's own commissions and payslips
import { useState } from 'react';
import { Empty, Page, Q, Row, Sheet, T } from '@/kit';
import { money, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { monthNow, monthText, nameOf, sums, useTeam, type Sum } from '@/lib/team';
import { MonthPick } from '@/screens/team/month';
import { Amounts, Bal, H, Ini } from '@/screens/team/parts';
import { PayLines } from './payroll/[id]';

const STATE: Record<string, string> = { due: 'مستنية الاعتماد', approved: 'معتمدة', paid: 'اتصرفت', cancelled: 'ملغية' };
export default function Pay() {
  const { can } = useTeam();
  const [m, setM] = useState(monthNow());
  const q = useQuery<{ lines: any[]; totals: { currency: string; net: number }[]; unpaidFromEarlier: Sum[] }>(can('commissions.view') ? `/api/v2/commissions/statement?period=${m}` : null, { fresh: 60 });
  const slips = useQuery<{ items: { runId: string; month: string; line: any }[] }>(can('payroll.view') ? '/api/v2/payroll/mine' : null, { fresh: 120 });
  const adv = useQuery<{ items: any[] }>(can('payroll.view') ? '/api/v2/payroll/my-advances' : null, { fresh: 120 });
  const [at, setAt] = useState<{ month: string; line: any } | null>(null);
  const open = (adv.data?.items || []).filter((x) => x.status === 'active');
  return (
    <Page t="مستحقاتي" home="/team/me" refresh={q}>
      {can('commissions.view') ? (
        <>
          <MonthPick m={m} onPick={setM} />
          <Q q={q}>{(d) => (
            <>
              <Bal t={`عمولة ${monthText(m)}`} of={d.totals.map((x) => ({ currency: x.currency, amount: x.net }))} s={d.unpaidFromEarlier?.length ? `ومن شهور قبلها لسه ما اتصرفش: ${sums(d.unpaidFromEarlier)}` : undefined} />
              {d.lines.filter((x) => x.status !== 'cancelled').map((x) => <Row key={x._id} lead={<Ini n={nameOf(x.customer) || 'ع'} k={x.amount < 0 ? 'bad' : 'ok'} />} t={nameOf(x.customer) || x.note || 'تعديل'} s={[x.commissionable ? `دفعة ${money(x.commissionable, x.currency)} · ${num(x.rate)}%` : x.note, STATE[x.status]].filter(Boolean).join(' · ')} arrow={false} end={<Amounts l={[{ currency: x.currency, amount: x.amount }]} c={x.amount < 0 ? 'bad' : undefined} />} />)}
              {!d.lines.length ? <Empty t="مفيش عمولات في الشهر ده" s="العمولة بتتحسب لما دفعة عميلك تتأكد." top={14} /> : null}
            </>
          )}</Q>
        </>
      ) : null}
      {can('payroll.view') ? (
        <>
          <H t="قسائم المرتب" />
          {(slips.data?.items || []).map((x) => <Row key={x.runId} icon="file-text" t={monthText(x.month, true)} s={money(x.line.net, x.line.currency)} onPress={() => setAt(x)} />)}
          {slips.data && !slips.data.items.length ? <T c="ink3">قسيمتك بتظهر هنا أول ما الكشف يتعتمد.</T> : null}
          {open.length ? <><H t="السلف" />{open.map((x) => <Row key={x._id} icon="credit-card" t={money(x.amount, x.currency)} s={`اتسدد منها ${money(x.repaid || 0, x.currency)}`} arrow={false} />)}</> : null}
        </>
      ) : null}
      <Sheet open={!!at} onClose={() => setAt(null)} t={at ? `قسيمة ${monthText(at.month, true)}` : ''}>{at ? <PayLines x={at.line} /> : null}</Sheet>
    </Page>
  );
}
