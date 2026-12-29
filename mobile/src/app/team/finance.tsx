// Money today: what came in, what is in each account, what waits
import { Btn, Page, Q, Row, Rw, T } from '@/kit';
import { count, curName } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { go, sums, useTeam, type Sum } from '@/lib/team';
import { Amounts, Bal, H, Two } from '@/screens/team/parts';

export type Today = { today: Sum[]; month: Sum[]; expensesMonth: Sum[]; pending: { payments: number; approvals: number; refunds: number }; overdue: { customers: number; amounts: Sum[] }; dueWeek: { customers: number; amounts: Sum[] } };
export type Account = { _id: string; nameAr: string; type: string; currency: string; active?: boolean; balance?: number };
const KIND: Record<string, string> = { bank: 'بنك', cash: 'نقدي', gateway: 'بوابة دفع', wallet: 'محفظة' };
const add = (l: { currency: string; amount: number }[]) => { const o: Record<string, number> = {}; for (const x of l) o[x.currency] = (o[x.currency] || 0) + x.amount; return Object.entries(o).map(([currency, amount]) => ({ currency, amount })).sort((a, b) => b.amount - a.amount); };
export default function Finance() {
  const { can } = useTeam();
  const all = can('accounts.view', 'all');
  const q = useQuery<Today>(all ? '/api/v2/finance/today' : null, { fresh: 30 });
  const acc = useQuery<{ items: Account[] }>(all ? '/api/v2/finance/accounts' : null, { fresh: 60 });
  const l = (acc.data?.items || []).filter((x) => x.active !== false);
  if (!all) return <Page t="الحسابات" home="/team/today"><Row icon="receipt-text" t="إيصالات التحويل" onPress={() => go('/team/receipts')} /><Row icon="credit-card" t="مستحقاتي" onPress={() => go('/team/pay')} /></Page>;
  return (
    <Page t="الحسابات" home="/team/admin" refresh={{ refreshing: q.refreshing, refresh: () => { q.refresh(); acc.refresh(); } }}>
      <Q q={q}>{(d) => (
        <>
          <Bal t="في الخزائن دلوقتي" of={add(l.map((x) => ({ currency: x.currency, amount: x.balance || 0 })))} />
          <Two items={[{ t: 'محصّل النهارده', n: sums(d.today) }, { t: 'مصروف الشهر', n: sums(d.expensesMonth) }]} />
          <Two items={[{ t: 'متأخرات', n: sums(d.overdue.amounts), s: d.overdue.customers ? count(d.overdue.customers, ['عميل واحد', 'عميلين', 'عملاء', 'عميل']) : 'مفيش متأخرات', hot: d.overdue.customers > 0, onPress: () => go('/team/receivables') }, { t: 'خلال أسبوع', n: sums(d.dueWeek.amounts), s: d.dueWeek.customers ? count(d.dueWeek.customers, ['عميل واحد', 'عميلين', 'عملاء', 'عميل']) : 'مفيش أقساط', onPress: () => go('/team/receivables') }]} />
          {d.pending.payments + d.pending.approvals ? <Row icon="badge-check" k="go" t="مستنية موافقتك" s={[d.pending.payments ? count(d.pending.payments, ['دفعة واحدة', 'دفعتين', 'دفعات', 'دفعة']) : '', d.pending.approvals ? count(d.pending.approvals, ['طلب واحد', 'طلبين', 'طلبات', 'طلب']) : ''].filter(Boolean).join('، ')} onPress={() => go('/team/approvals')} /> : null}
          <Row icon="receipt-text" t="لينكات الدفع" s="الدفع الإلكتروني من الموقع واللينكات" onPress={() => go('/team/pay-links')} />
          <H t="الخزائن" />
          {l.map((x) => <Row key={x._id} icon={x.type === 'cash' ? 'briefcase' : 'landmark'} t={x.nameAr} s={[KIND[x.type] || '', curName(x.currency)].filter(Boolean).join(' · ')} arrow={false} end={<Amounts l={[{ currency: x.currency, amount: x.balance || 0 }]} />} />)}
          {!l.length ? <T c="ink3">الخزائن بتتضاف من الـ CRM على الكمبيوتر.</T> : null}
          <Rw g={10} style={{ marginTop: 16 }}><Btn t="مصروف جديد" icon="plus" onPress={() => go('/team/expense')} style={{ flex: 1 }} /><Btn k="s" t="المدفوعات" onPress={() => go('/team/payments')} style={{ flex: 1 }} /></Rw>
        </>
      )}</Q>
    </Page>
  );
}
