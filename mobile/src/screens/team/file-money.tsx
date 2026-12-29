// A customer's money: what is left, each charge with its instalments, the payments, and what can be done
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Btn, Cl, DateField, F1, Fail, Field, Fields, Gap, Ib, Icon, Label, Loading, Price, Row, Rw, Select, Sheet, Sq, Sqi, T, Tag, Tap, Void, useTheme, type SqKind } from '@/kit';
import { addDays, curName, date, dayKey, ltr, money, num, todayKey } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { METHODS, fileTouch, go, useRun, useTeam, type Customer, type Finance } from '@/lib/team';
import { Bal, H } from './parts';
import { LinkCard, usePayLinks } from './pay-link';

export const PAID: Record<string, readonly [string, '' | 'ok' | 'go' | 'bad']> = { pending: ['مستنية التأكيد', 'go'], confirmed: ['اتأكدت', 'ok'], rejected: ['اترفضت', 'bad'], voided: ['ملغية', 'bad'], void: ['ملغية', 'bad'] };
const LATE: Record<string, readonly [string, SqKind, 'check' | 'clock' | 'x']> = { paid: ['اتدفع', 'ok', 'check'], partial: ['اتدفع جزء', 'go', 'clock'], overdue: ['متأخر', 'bad', 'clock'], due: ['لسه', '', 'clock'], upcoming: ['لسه', '', 'clock'], pending: ['لسه', '', 'clock'] };
const amountOf = (v: string) => Number(v.replace(/[,٬\s]/g, '')) || 0;

export function FileMoney({ x }: { x: Customer }) {
  const { c } = useTheme();
  const { can } = useTeam();
  const q = useQuery<Finance>(`/api/v2/customers/${x.id}/finance`, { fresh: 15 });
  const rc = useQuery<{ items: any[]; waiting: number }>(can('payments.create') ? `/api/v2/transfer-receipts?state=waiting&customer=${x.id}` : null, { fresh: 15 });
  const links = usePayLinks(x.id, can('payments.create') && !x.erasedAt);
  const [edit, setEdit] = useState<any>(null);
  const [add, setAdd] = useState(false);
  if (!q.data) return q.error ? <Fail e={q.error} retry={q.reload} /> : <Loading h={260} />;
  const f = q.data, active = f.charges.filter((y) => y.status === 'active');
  const all = active.flatMap((y) => y.installmentStatus || []);
  const mayCharge = can('customer_financial.create') && x.permissions.canEdit;
  const mayPay = can('payments.create') && x.permissions.canEdit;
  const waiting = rc.data?.items || [];
  const slips = waiting.map((y) => (
    <Tap key={y.id} onPress={() => go(`/team/receipt/${y.id}`)} scale={0.99} style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 15, borderRadius: 17, backgroundColor: c.gs }}>
      <Icon n="receipt-text" s={22} c="gk" /><F1><T f="b">إيصال جديد مستني المراجعة</T>{y.amount ? <T size={14} c="ink2">{y.amount}</T> : null}</F1><Icon n="chevron-left" s={19} c="gk" />
    </Tap>
  ));
  const sent = links.data?.items.length ? <><H t="لينكات الدفع" />{links.data.items.map((o) => <LinkCard key={o.id} o={o} canMake={links.data!.canMake} />)}</> : null;
  if (!f.charges.length && !f.payments.length) return (
    <View>{slips}{sent}<Gap h={12} /><Void icon="credit-card" t="لسه مفيش رسوم" s="سجّل العميل في برنامج، أو ضيف مستحق بنفسك.">
      {can('enrollments.create') && x.permissions.canEdit ? <Btn sm t="سجّله في برنامج" onPress={() => go(`/team/enroll/${x.id}`)} /> : null}{mayCharge ? <Btn sm k="s" t="ضيف مستحق" onPress={() => setAdd(true)} /> : null}</Void>
      <ChargeAdd x={x} open={add} onClose={() => setAdd(false)} /></View>
  );
  return (
    <View>
      {f.byCurrency.map((b) => (
        <Bal key={b.currency} t={b.remaining > 0 ? 'المتبقي' : 'سدّد بالكامل'} of={[{ currency: b.currency, amount: b.remaining > 0 ? b.remaining : b.paid }]} s={`دفع ${num(b.paid)} من ${money(b.charged, b.currency)}`}>
          {all.length > 1 && f.byCurrency.length === 1 ? <View style={{ marginTop: 12 }}><Sq n={all.length} done={all.filter((i) => i.status === 'paid').length} big light now={false} max={24} /></View> : null}
        </Bal>
      ))}
      {slips}
      {active.map((y) => (
        <View key={y._id}>
          <H t={y.description || y.enrollment?.programTitleAr || y.chargeNo} end={can('customer_financial.update') && x.permissions.canEdit ? <Ib n="pencil" s={20} label="عدّل المستحق" onPress={() => setEdit(y)} /> : null} />
          <T size={14} c="ink3">{ltr(y.chargeNo)} · {money(y.netAmount, y.currency)}{y.discount?.status === 'approved' && y.discount.amount ? ` بعد خصم ${num(y.discount.amount)}` : ''}</T>
          {y.discount?.status === 'pending' ? <View style={{ marginTop: 6, alignItems: 'flex-start' }}><Tag k="go" t={`خصم ${num(y.discount.amount)} مستني الموافقة`} /></View> : null}
          {(y.installmentStatus || []).map((i: any) => {
            const late = i.status !== 'paid' && dayKey(i.dueDate) < todayKey();
            const [w, k, ic] = LATE[late && i.status !== 'partial' ? 'overdue' : i.status] || LATE.upcoming;
            return (
              <Rw key={i.no} g={13} style={{ minHeight: 64, paddingVertical: 8 }}>
                <Sqi n={ic} k={late ? 'bad' : k} /><F1><T f="b">{(y.installmentStatus.length === 1 ? 'دفعة واحدة' : ORD[i.no - 1]) || `القسط ${num(i.no)}`}</T><T size={13.5} lh={21} f={late ? 'b' : 'r'} c={late ? 'bad' : 'ink3'}>{late ? 'متأخر، ' : ''}{date(i.dueDate)}{i.status === 'partial' ? ` · فاضل ${num(i.remaining)}` : i.status === 'paid' ? ` · ${w}` : ''}</T></F1><Price n={i.amount} cur={y.currency} size={16} />
              </Rw>
            );
          })}
        </View>
      ))}
      {mayPay || mayCharge ? <Rw g={10} style={{ marginTop: 16 }}>{mayPay ? <Btn t="سجّل دفعة" icon="plus" onPress={() => go(`/team/pay-in/${x.id}`)} style={{ flex: 1 }} /> : null}{mayCharge ? <Btn k="s" t="ضيف مستحق" onPress={() => setAdd(true)} style={{ flex: 1 }} /> : null}</Rw> : null}
      {sent}
      {f.payments.length ? <><H t="الدفعات" />{f.payments.map((p) => { const [w, k] = PAID[p.status] || ['', '']; return <Row key={p._id} icon="receipt-text" k={k} t={money(p.amount, p.currency)} s={[METHODS[p.method], date(p.paidAt), ltr(p.receiptNo)].filter(Boolean).join(' · ')} end={<Tag t={w} k={k} />} onPress={() => go(`/team/payment/${p._id}`)} arrow={false} />; })}</> : null}
      <ChargeAdd x={x} open={add} onClose={() => setAdd(false)} />
      {edit ? <ChargeEdit key={edit._id + edit.__v} x={x} ch={edit} onClose={() => setEdit(null)} /> : null}
    </View>
  );
}
const ORD = ['القسط الأول', 'القسط الثاني', 'القسط الثالث', 'القسط الرابع', 'القسط الخامس', 'القسط السادس', 'القسط السابع', 'القسط الثامن', 'القسط التاسع', 'القسط العاشر'];
export const CURRENCIES = [{ k: 'SAR', t: 'ريال سعودي' }, { k: 'EGP', t: 'جنيه مصري' }, { k: 'AED', t: 'درهم إماراتي' }, { k: 'USD', t: 'دولار أمريكي' }];
export function useCurrencies() {
  const q = useQuery<{ items: { code: string; nameAr: string; active: boolean }[] }>('/api/v2/finance/currencies', { fresh: 900 });
  return q.data ? q.data.items.filter((x) => x.active !== false).map((x) => ({ k: x.code, t: x.nameAr })) : CURRENCIES;
}
export const Num = ({ label, value, onChange, cur, need, hint, fixed }: { label: string; value: string; onChange: (v: string) => void; cur?: string; need?: boolean; hint?: string; fixed?: boolean }) => <Field editable={!fixed} style={{ flex: 1 }} label={label} hint={hint} need={need} type="decimal" ltr value={value} onChange={onChange} suffix={cur ? curName(cur) : undefined} />;
export { amountOf };

// A program's price is the website's, in riyals, and is not typed over (28 Dec 2026): an agreement on
// less is a discount. Its own discount on the website is taken off here, as the website shows it.
export function sitePrice(p?: { price?: number; pdfPrice?: number; discountPercent?: number; currency?: string } | null, pdf = false) {
  const off = 100 - Math.min(Math.max(p?.discountPercent || 0, 0), 90), v = pdf && (p?.pdfPrice || 0) > 0 ? p!.pdfPrice! : p?.price || 0;
  return Math.round(v * off) / 100;
}
function ChargeAdd({ x, open, onClose }: { x: Customer; open: boolean; onClose: () => void }) {
  const { busy, run } = useRun();
  const en = useQuery<{ items: any[] }>(open ? `/api/v2/customers/${x.id}/enrollments` : null, { fresh: 60 });
  const [f, set] = useState({ enrollment: '', description: '', amount: '', discount: '', discountReason: '', count: '1', first: '', due: todayKey() });
  const n = Math.max(1, Math.min(60, Math.round(amountOf(f.count)) || 1));
  const e = en.data?.items.find((i) => i._id === f.enrollment);
  const prog = useQuery<{ item: any }>(e ? `/api/v2/programs/${e.program?._id || e.program}` : null, { fresh: 60 });
  const site = e ? sitePrice(prog.data?.item, e.certificateDelivery === 'pdf') : 0;
  const amount = site > 0 ? site : amountOf(f.amount), off = amountOf(f.discount);
  const save = async () => { if (await run('ch', '/api/v2/charges', { body: { customer: x.id, enrollment: f.enrollment || undefined, description: f.description.trim(), listAmount: amount, currency: site > 0 ? prog.data?.item.currency || 'SAR' : 'SAR', discount: off, discountReason: f.discountReason.trim(), now: true, installments: { count: n, firstDue: f.due, everyMonths: 1, firstAmount: n > 1 && f.first ? amountOf(f.first) : undefined } }, ok: 'اتضاف المستحق', touch: fileTouch(x.id) })) onClose(); };
  return (
    <Sheet open={open} onClose={onClose} t="مستحق جديد" s={x.nameAr || x.name} foot={<Btn t="حفظ" onPress={save} loading={busy === 'ch'} disabled={!amount || off >= amount || (off > 0 && !f.discountReason.trim()) || !!(e && prog.loading) || (!f.enrollment && !f.description.trim())} style={{ flex: 1 }} />}>
      <Fields>
        {en.data?.items.length ? <Select label="على برنامج" title="البرنامج" value={f.enrollment} onChange={(enrollment) => set({ ...f, enrollment })} items={[...en.data.items.map((e) => ({ k: e._id, t: e.programTitleAr, s: e.enrollmentNo })), { k: '', t: 'مش على برنامج' }]} placeholder="اختار البرنامج" /> : null}
        <Field label="الوصف" need={!f.enrollment} value={f.description} onChange={(description) => set({ ...f, description })} placeholder="مثال: رسوم الماجستير" />
        <Rw g={12} style={{ alignItems: 'flex-end' }}><Num label="المبلغ الكلي" need fixed={site > 0} value={site > 0 ? String(site) : f.amount} onChange={(v) => set({ ...f, amount: v })} cur="SAR" /><Num label="الخصم" value={f.discount} onChange={(discount) => set({ ...f, discount })} /></Rw>
        {site > 0 ? <T size={14} c="ink3">السعر ثابت من الموقع. لو متفقين على أقل، اكتب الفرق في الخصم.</T> : null}
        {off > 0 ? <Field label="سبب الخصم" need value={f.discountReason} onChange={(discountReason) => set({ ...f, discountReason })} /> : null}
        <Rw g={12} style={{ alignItems: 'flex-end' }}><Num label="عدد الأقساط" value={f.count} onChange={(count) => set({ ...f, count })} />{n > 1 ? <Num label="أول دفعة" hint="اختياري" value={f.first} onChange={(first) => set({ ...f, first })} /> : null}</Rw>
        <DateField label="ميعاد أول دفعة" value={f.due} onChange={(due) => set({ ...f, due })} />
      </Fields>
    </Sheet>
  );
}
// Correcting a charge: its amount, discount and every instalment, as in the CRM
function ChargeEdit({ x, ch, onClose }: { x: Customer; ch: any; onClose: () => void }) {
  const { busy, run } = useRun();
  const { can } = useTeam();
  const curs = useCurrencies();
  const [f, set] = useState({ description: ch.description || '', amount: String(ch.listAmount), discount: ch.discount?.amount ? String(ch.discount.amount) : '', discountReason: ch.discount?.reason || '', currency: ch.currency as string, reason: '' });
  const [rows, setRows] = useState<{ dueDate: string; amount: string }[]>(() => (ch.installments?.length ? ch.installments : [{ dueDate: ch.createdAt, amount: ch.netAmount }]).map((i: any) => ({ dueDate: dayKey(i.dueDate), amount: String(i.amount) })));
  const net = useMemo(() => amountOf(f.amount) - amountOf(f.discount), [f.amount, f.discount]);
  const list = rows.length === 1 ? [{ dueDate: rows[0].dueDate, amount: net }] : rows.map((r) => ({ dueDate: r.dueDate, amount: amountOf(r.amount) }));
  const sum = Math.round(list.reduce((n, r) => n + r.amount, 0) * 100) / 100, off = Math.round((net - sum) * 100) / 100;
  const split = (n: number) => { const each = Math.floor(net / n), start = rows[0]?.dueDate || todayKey(); setRows(Array.from({ length: n }, (_, i) => { const d = new Date(`${start}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + i); return { dueDate: d.toISOString().slice(0, 10), amount: String(i === n - 1 ? net - each * (n - 1) : each) }; })); };
  const save = async () => { if (await run('ch', `/api/v2/charges/${ch._id}`, { method: 'PUT', body: { __v: ch.__v, description: f.description.trim(), listAmount: amountOf(f.amount), discount: amountOf(f.discount), discountReason: f.discountReason.trim(), currency: f.currency, installments: list, reason: f.reason.trim() }, ok: 'اتعدّل المستحق', touch: fileTouch(x.id) })) onClose(); };
  return (
    <Sheet open onClose={onClose} t="عدّل المستحق" s={ltr(ch.chargeNo)} foot={<Btn t="حفظ" onPress={save} loading={busy === 'ch'} disabled={net <= 0 || off !== 0 || !f.description.trim()} style={{ flex: 1 }} />}>
      <Fields>
        <Field label="الوصف" need value={f.description} onChange={(description) => set({ ...f, description })} />
        <Rw g={12} style={{ alignItems: 'flex-end' }}><Num label="المبلغ الكلي" need value={f.amount} onChange={(amount) => set({ ...f, amount })} /><Num label="الخصم" value={f.discount} onChange={(discount) => set({ ...f, discount })} /></Rw>
        {amountOf(f.discount) ? <Field label="سبب الخصم" value={f.discountReason} onChange={(discountReason) => set({ ...f, discountReason })} /> : null}
        <Select label="العملة" title="العملة" value={f.currency} onChange={(currency) => set({ ...f, currency })} items={curs} />
        <View>
          <Label t="الأقساط" />
          <Cl g={10}>
            {rows.map((r, i) => (
              <Rw key={i} g={10} style={{ alignItems: 'flex-end' }}>
                <DateField style={{ flex: 1.15 }} value={r.dueDate} onChange={(dueDate) => setRows(rows.map((y, j) => (j === i ? { ...y, dueDate } : y)))} />
                {rows.length > 1 ? <><Field style={{ flex: 1 }} ltr type="decimal" value={r.amount} onChange={(amount) => setRows(rows.map((y, j) => (j === i ? { ...y, amount } : y)))} /><Ib n="x" s={20} label={`احذف القسط ${i + 1}`} onPress={() => setRows(rows.filter((_, j) => j !== i))} /></> : <F1><T f="b" style={{ paddingVertical: 14 }}>{money(net > 0 ? net : 0, f.currency)}</T></F1>}
              </Rw>
            ))}
          </Cl>
          <Rw g={8} style={{ marginTop: 10, flexWrap: 'wrap' }}>
            <Btn sm k="s" icon="plus" t="قسط" onPress={() => setRows([...(rows.length === 1 ? [{ ...rows[0], amount: String(net) }] : rows), { dueDate: addDays(rows[rows.length - 1]?.dueDate || todayKey(), 30), amount: off > 0 ? String(off) : '0' }])} />
            {rows.length > 1 && off !== 0 ? <Btn sm k="s" t="وزّعهم بالتساوي" onPress={() => split(rows.length)} /> : null}
          </Rw>
          {off !== 0 ? <T f="s" size={14} c="bad" style={{ marginTop: 8 }}>{off > 0 ? `فاضل ${money(off, f.currency)} مش متوزعين على الأقساط.` : `الأقساط أكتر من المطلوب بـ ${money(-off, f.currency)}.`}</T> : null}
        </View>
        <Field label="سبب التعديل" hint="بيتسجّل في السجل" value={f.reason} onChange={(reason) => set({ ...f, reason })} />
        {can('payments.approve', 'all') ? null : <T size={13.5} c="ink3">التعديل بيظهر في سجل العميل وسجل العمليات.</T>}
      </Fields>
    </Sheet>
  );
}
