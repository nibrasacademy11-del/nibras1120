// Enrolling a customer: the programme, then the group; the charge is added in the same step
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Check, DateField, Empty, Field, Fields, Find, Gap, Label, Loading, Option, Page, Price, Q, Row, Rw, Select, Sheet, T } from '@/kit';
import { date, money, norm, num, todayKey } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { fileTouch, useRun, useTeam, type Customer } from '@/lib/team';
import { amountOf, Num, sitePrice } from '@/screens/team/file-money';
import { Chips } from '@/screens/team/sheets';

export type Prog = { _id: string; titleAr: string; titleEn: string; type: string; duration: string; price: number; pdfPrice: number; discountPercent: number; currency: string; status: string; modules: number };
export const TYPE: Record<string, string> = { course: 'دورة', diploma: 'دبلوم', master: 'ماجستير', phd: 'دكتوراه', doctorate: 'دكتوراه' };
export default function Enroll() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const cust = useQuery<{ item: Customer }>(`/api/v2/customers/${id}`);
  const q = useQuery<{ items: Prog[]; total: number }>('/api/v2/programs?limit=300', { fresh: 600 });
  const [s, setS] = useState('');
  const [type, setType] = useState('');
  const [at, setAt] = useState<Prog | null>(null);
  const name = cust.data?.item.nameAr || cust.data?.item.name || '';
  return (
    <Page t="تسجيل في برنامج" home="/team/customers">
      {name ? <T c="ink2" style={{ marginBottom: 10 }}>{name}</T> : null}
      <Q q={q}>{(d) => {
        const types = [...new Set(d.items.map((x) => x.type))];
        const l = d.items.filter((x) => (!type || x.type === type) && norm(`${x.titleAr} ${x.titleEn}`).includes(norm(s)));
        return (
          <>
            <Find value={s} onChange={setS} placeholder={`ابحث في ${num(d.total)} برنامج`} />
            {types.length > 1 ? <View style={{ marginVertical: 12 }}><Chips at={type} onPick={(k) => setType(k === type ? '' : k)} items={types.map((k) => [k, TYPE[k] || k] as const)} /></View> : null}
            {l.map((x) => <Row key={x._id} icon="graduation-cap" k="br" t={x.titleAr} lines={2} s={[TYPE[x.type], x.duration].filter(Boolean).join(' · ')} end={<Price n={Math.round(x.price * (1 - (x.discountPercent || 0) / 100))} cur={x.currency} size={16} />} arrow={false} onPress={() => setAt(x)} />)}
            {!l.length ? <Empty t="مفيش برنامج بالاسم ده" /> : null}
          </>
        );
      }}</Q>
      {at ? <Confirm key={at._id} p={at} id={id} name={name} onClose={() => setAt(null)} /> : null}
    </Page>
  );
}
function Confirm({ p, id, name, onClose }: { p: Prog; id: string; name: string; onClose: () => void }) {
  const { can } = useTeam();
  const { busy, run } = useRun();
  const g = useQuery<{ items: any[] }>(`/api/v2/cohorts?program=${p._id}`, { fresh: 60 });
  const price = sitePrice(p);
  const two = p.pdfPrice > 0;
  const may = can('customer_financial.create');
  const [f, set] = useState({ cohort: 'auto', cert: two ? 'delivery' : '', bill: may, amount: price > 0 ? String(price) : '', discount: '', why: '', count: '1', first: '', due: todayKey() });
  const n = Math.max(1, Math.min(60, Math.round(amountOf(f.count)) || 1));
  const open = (g.data?.items || []).filter((x) => ['open', 'running', 'planned', 'upcoming'].includes(x.status));
  const site = sitePrice(p, f.cert === 'pdf'), amount = site > 0 ? site : amountOf(f.amount), off = f.bill ? amountOf(f.discount) : 0;
  const save = async () => {
    const r = await run<{ item: { _id: string } }>('en', '/api/v2/enrollments', { body: { customer: id, program: p._id, cohort: ['auto', 'none'].includes(f.cohort) ? undefined : f.cohort, autoGroup: f.cohort === 'auto', certificateDelivery: f.cert || undefined }, touch: fileTouch(id) });
    if (!r) return;
    if (f.bill && amount) await run('en', '/api/v2/charges', { body: { customer: id, enrollment: r.item._id, description: `رسوم ${p.titleAr}`, currency: p.currency || 'SAR', listAmount: amount, discount: off, discountReason: f.why.trim(), now: true, installments: { count: n, firstDue: f.due, everyMonths: 1, firstAmount: n > 1 && f.first ? amountOf(f.first) : undefined } }, ok: 'اتسجّل في البرنامج واتضافت الرسوم', touch: fileTouch(id) });
    onClose(); router.back();
  };
  return (
    <Sheet open onClose={onClose} t={p.titleAr} s={name} full foot={<Btn t="سجّله في البرنامج" onPress={save} loading={busy === 'en'} disabled={off > 0 && (off >= amount || !f.why.trim())} style={{ flex: 1 }} />}>
      <Fields>
        {!g.data ? <Loading h={80} /> : <Select label="المجموعة" title="المجموعة" value={f.cohort} onChange={(cohort) => set({ ...f, cohort })} items={[{ k: 'auto', t: 'أقرب مجموعة مفتوحة', s: open.length ? undefined : 'مفيش مجموعة مفتوحة، هيدخل قايمة الانتظار' }, ...open.map((x) => ({ k: x._id as string, t: x.nameAr, s: [x.startDate ? `تبدأ ${date(x.startDate)}` : '', x.schedule].filter(Boolean).join(' · ') })), { k: 'none', t: 'من غير مجموعة دلوقتي' }]} />}
        {two ? <View><Label t="الشهادة" /><Option on={f.cert === 'delivery'} t="مطبوعة وتوصيل" s="النسخة الورقية تتبعت للعميل" end={<T f="b" size={14}>{money(price, p.currency)}</T>} onPress={() => set({ ...f, cert: 'delivery', amount: String(price) })} /><Gap h={8} /><Option on={f.cert === 'pdf'} t="PDF فقط" s="تنزل من حسابه" end={<T f="b" size={14}>{money(p.pdfPrice, p.currency)}</T>} onPress={() => set({ ...f, cert: 'pdf', amount: String(p.pdfPrice) })} /></View> : null}
        {may ? <Check on={f.bill} onPress={() => set({ ...f, bill: !f.bill })} label="ضيف الرسوم على العميل"><T f="s">ضيف الرسوم على العميل</T></Check> : null}
        {f.bill ? (
          <>
            <Rw g={12} style={{ alignItems: 'flex-end' }}><Num label="المبلغ" need fixed={site > 0} value={site > 0 ? String(site) : f.amount} onChange={(v) => set({ ...f, amount: v })} cur={p.currency} /><Num label="الخصم" value={f.discount} onChange={(discount) => set({ ...f, discount })} /></Rw>
            {site > 0 ? <T size={14} c="ink3">السعر ثابت من الموقع. لو متفقين على أقل، اكتب الفرق في الخصم.</T> : null}
            {off > 0 ? <Field label="سبب الخصم" need value={f.why} onChange={(why) => set({ ...f, why })} /> : null}
            <Rw g={12} style={{ alignItems: 'flex-end' }}><Num label="عدد الأقساط" value={f.count} onChange={(count) => set({ ...f, count })} /></Rw>
            {n > 1 ? <Num label="أول دفعة" hint="اللي اتفقتوا عليه، أو سيبها فاضية" value={f.first} onChange={(first) => set({ ...f, first })} /> : null}
            <DateField label="ميعاد أول دفعة" value={f.due} onChange={(due) => set({ ...f, due })} />
          </>
        ) : null}
      </Fields>
    </Sheet>
  );
}
