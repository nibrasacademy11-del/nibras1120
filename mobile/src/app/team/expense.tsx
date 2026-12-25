import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, DateField, Field, Fields, Label, Page, Select, ask, toast } from '@/kit';
import { errorText, upload, type Picked } from '@/lib/api';
import { curName, todayKey } from '@/lib/format';
import { touch, useQuery } from '@/lib/query';
import { useRun } from '@/lib/team';
import { AmountBox } from '@/screens/team/amount';
import { DocFile } from '@/screens/team/file-docs';
import { amountOf } from '@/screens/team/file-money';
import { Chips } from '@/screens/team/sheets';
import type { Account } from './finance';

const USUAL = ['إيجار', 'إعلانات', 'رواتب محاضرين', 'طباعة شهادات', 'إنترنت', 'شحن'];
export default function Expense() {
  const acc = useQuery<{ items: Account[] }>('/api/v2/finance/accounts', { fresh: 60 });
  const old = useQuery<{ categories: string[] }>('/api/v2/expenses?limit=1', { fresh: 300 });
  const { busy, run } = useRun();
  const [f, set] = useState({ amount: '', category: '', own: '', account: '', date: todayKey(), payee: '', description: '' });
  const [file, setFile] = useState<Picked | null>(null);
  const l = (acc.data?.items || []).filter((x) => x.active !== false);
  const at = l.find((x) => x._id === f.account) || l[0];
  const cats = [...new Set([...(old.data?.categories || []), ...USUAL])].slice(0, 12);
  const category = f.category === '+' ? f.own.trim() : f.category;
  const save = async () => {
    const short = (at?.balance || 0) < amountOf(f.amount);
    if (short && !await ask({ t: 'الرصيد مش مكفّي', s: `اللي في ${at?.nameAr} أقل من المبلغ. تسجّله برضه؟`, yes: 'سجّله' })) return;
    const again = ['/api/v2/expenses', '/api/v2/finance', '/api/v2/insights'];
    const r = await run<{ item: { _id: string } }>('save', '/api/v2/expenses', { body: { account: at?._id, amount: amountOf(f.amount), category, date: f.date, payee: f.payee.trim(), description: f.description.trim(), allowNegative: short }, ok: 'اتسجّل المصروف', touch: again });
    if (!r) return;
    if (file) try { await upload(`/api/v2/expenses/${r.item._id}/receipt`, file, {}); touch(...again); } catch (e) { toast(`اتسجّل المصروف من غير الفاتورة. ${errorText(e, 'ar')}`, true); }
    router.back();
  };
  return (
    <Page t="مصروف جديد" home="/team/expenses" foot={<Btn t="سجّل المصروف" onPress={save} loading={busy === 'save'} disabled={!amountOf(f.amount) || !category || !at} style={{ flex: 1 }} />}>
      <Fields>
        <AmountBox value={f.amount} onChange={(amount) => set({ ...f, amount })} cur={at?.currency || 'SAR'} />
        <View><Label t="البند" need /><Chips at={f.category} onPick={(k) => set({ ...f, category: k })} items={[...cats.map((k) => [k, k] as const), ['+', 'بند تاني']]} /></View>
        {f.category === '+' ? <Field label="اسم البند" need value={f.own} onChange={(own) => set({ ...f, own })} /> : null}
        <Select label="اتدفع من" title="اتدفع من" need value={at?._id || ''} onChange={(account) => set({ ...f, account })} items={l.map((x) => ({ k: x._id, t: x.nameAr, s: curName(x.currency) }))} />
        <DateField label="التاريخ" value={f.date} max={todayKey()} onChange={(date) => set({ ...f, date })} />
        <Field label="اتدفع لمين" hint="اختياري" value={f.payee} onChange={(payee) => set({ ...f, payee })} />
        <Field label="ملاحظة" hint="اختياري" value={f.description} onChange={(description) => set({ ...f, description })} />
        <DocFile file={file} set={setFile} t="صوّر الفاتورة" s="اختياري" />
      </Fields>
    </Page>
  );
}
