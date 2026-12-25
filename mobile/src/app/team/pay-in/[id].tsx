// Recording money a customer has already paid; it can be started from the receipt they sent
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, DateField, F1, Fail, Field, Fields, Label, Loading, Note, Page, Rw, Select, T, toast } from '@/kit';
import { curName, ltr, money, num, todayKey } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { fileTouch, useRun, useTeam, type Customer, type Finance } from '@/lib/team';
import { AmountBox } from '@/screens/team/amount';
import { amountOf } from '@/screens/team/file-money';
import { Ini } from '@/screens/team/parts';
import { Chips } from '@/screens/team/sheets';

type Acc = { _id: string; nameAr: string; type: string; currency: string; active?: boolean };
export default function PayIn() {
  const { id, receipt, amount } = useLocalSearchParams<{ id: string; receipt?: string; amount?: string }>();
  const q = useQuery<{ item: Customer }>(`/api/v2/customers/${id}`);
  const fin = useQuery<Finance>(`/api/v2/customers/${id}/finance`);
  const acc = useQuery<{ items: Acc[] }>('/api/v2/finance/accounts', { fresh: 300 });
  const e = q.error || fin.error || acc.error;
  if (!q.data || !fin.data || !acc.data) return <Page t="سجّل دفعة" home="/team/customers">{e ? <Fail e={e} retry={() => { q.reload(); fin.reload(); acc.reload(); }} /> : <Loading />}</Page>;
  return <Form x={q.data.item} fin={fin.data} accounts={acc.data.items.filter((a) => a.active !== false)} receipt={receipt} amount={amount} />;
}
function Form({ x, fin, accounts, receipt, amount }: { x: Customer; fin: Finance; accounts: Acc[]; receipt?: string; amount?: string }) {
  const { can } = useTeam();
  const { busy, run } = useRun();
  const open = fin.charges.filter((c) => c.status === 'active' && c.balance?.remaining > 0);
  const [charge, setCharge] = useState<string>(open[0]?._id || '');
  const ch = open.find((c) => c._id === charge);
  const due = ch?.installmentStatus?.find((i: any) => i.status !== 'paid');
  const said = amount ? amountOf(amount.replace(/[^\d.,]/g, '')) : 0;
  const first = accounts.find((a) => a.currency === (ch?.currency || 'SAR')) || accounts[0];
  const [f, set] = useState({ amount: said ? String(said) : due ? String(due.remaining) : '', account: first?._id || '', method: receipt ? 'bank_transfer' : first?.type === 'cash' ? 'cash' : 'bank_transfer', paidAt: todayKey(), reference: '', note: '', cover: '', no: due?.no ? String(due.no) : '' });
  const a = accounts.find((y) => y._id === f.account);
  const other = !!ch && !!a && a.currency !== ch.currency;
  const save = async () => {
    const r = await run<any>('pay', '/api/v2/payments', { body: { customer: x.id, account: f.account, method: f.method, amount: amountOf(f.amount), paidAt: f.paidAt, charge: charge || undefined, chargeAmount: other && f.cover ? amountOf(f.cover) : undefined, installmentNo: f.no ? Number(f.no) : undefined, reference: f.reference.trim(), note: f.note.trim(), receipt: receipt || undefined }, touch: [...fileTouch(x.id), '/api/v2/payments', '/api/v2/transfer-receipts', '/api/v2/finance', '/api/v2/insights'] });
    if (!r) return;
    toast(r.item?.status === 'confirmed' || can('payments.approve', 'all') ? 'اتسجلت الدفعة ووصل العميل إيصال' : 'اتسجلت، والإدارة هتأكدها');
    router.back(); if (receipt) setTimeout(() => router.canGoBack() && router.back(), 40);
  };
  if (!accounts.length) return <Page t="سجّل دفعة" home="/team/customers"><Note icon="info">مفيش خزنة أو حساب مسموح لك تسجّل عليه. كلّم الإدارة تفتح لك حساب.</Note></Page>;
  return (
    <Page t="سجّل دفعة" home="/team/customers" foot={<Btn t="سجّل الدفعة" icon="check" onPress={save} loading={busy === 'pay'} disabled={!amountOf(f.amount) || !f.account || (other && !amountOf(f.cover))} style={{ flex: 1 }} />}>
      <Rw g={12} style={{ paddingBottom: 14 }}><Ini n={x.name} k="ok" /><F1><T f="b" size={15.5}>{x.nameAr || x.name}</T><T size={13.5} c="ink3">{ch ? `المتبقي ${money(ch.balance.remaining, ch.currency)}` : ltr(x.customerNo)}</T></F1></Rw>
      <Fields>
        <AmountBox value={f.amount} onChange={(v) => set({ ...f, amount: v })} cur={a?.currency || 'SAR'} />
        <Select label="دخلت على" title="دخلت على أنهي حساب؟" value={f.account} onChange={(account) => set({ ...f, account, method: accounts.find((y) => y._id === account)?.type === 'cash' ? 'cash' : f.method === 'cash' ? 'bank_transfer' : f.method })} items={accounts.map((y) => ({ k: y._id, t: y.nameAr, s: curName(y.currency) }))} />
        <View><Label t="الطريقة" /><Chips at={f.method} onPick={(method) => set({ ...f, method })} items={[['bank_transfer', 'تحويل بنكي'], ['cash', 'نقدي'], ['card', 'بطاقة'], ['wallet', 'محفظة'], ['other', 'أخرى']]} /></View>
        {open.length ? <Select label="على أنهي مستحق؟" title="المستحق" value={charge} onChange={(k) => { setCharge(k); const y = open.find((z) => z._id === k), i = y?.installmentStatus?.find((z: any) => z.status !== 'paid'); set({ ...f, no: i?.no ? String(i.no) : '' }); }} items={[...open.map((y) => ({ k: y._id as string, t: y.description, s: `فاضل ${money(y.balance.remaining, y.currency)}` })), { k: '', t: 'من غير مستحق', s: 'تفضل دفعة لحساب العميل' }]} /> : null}
        {ch && ch.installmentStatus?.length > 1 ? <Select label="أنهي قسط؟" title="القسط" value={f.no} onChange={(no) => set({ ...f, no })} items={ch.installmentStatus.filter((i: any) => i.status !== 'paid').map((i: any) => ({ k: String(i.no), t: `القسط ${num(i.no)}`, s: `فاضل ${money(i.remaining, ch.currency)}` }))} /> : null}
        {other ? <Field label={`بتغطي كام من المستحق (${curName(ch.currency)})؟`} need ltr type="decimal" value={f.cover} onChange={(cover) => set({ ...f, cover })} hint="لأن عملة الدفعة غير عملة المستحق" /> : null}
        <DateField label="تاريخ الدفع" value={f.paidAt} max={todayKey()} onChange={(paidAt) => set({ ...f, paidAt })} />
        <Field label="رقم العملية" hint="اختياري" ltr value={f.reference} onChange={(reference) => set({ ...f, reference })} />
        <Field label="ملاحظة" hint="اختياري" value={f.note} onChange={(note) => set({ ...f, note })} />
      </Fields>
    </Page>
  );
}
