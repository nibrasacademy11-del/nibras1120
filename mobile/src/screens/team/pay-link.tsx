// A payment link a team leader, or anyone above, makes for a customer (29 Dec 2026): in the customer's
// name, phone and email, sent by the academy's own email and paid on the website. This is the team's
// side only: nothing is paid in the app.
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Cl, F1, Fail, Field, Fields, Loading, Note, Phone, Row, Rw, Select, Seg, Sheet, T, Tag, Toggle, ask, useTheme } from '@/kit';
import { ago, curName, date, ltr, money } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { copy, share } from '@/lib/share';
import { fileTouch, openFileOf, useRun } from '@/lib/team';
import { Num, amountOf, sitePrice } from './file-money';

export type PayLink = {
  id: string; status: string; attention: string; amount: number; currency: string; items: string[]; test: boolean; at: string; dueAt: string; link: string; paidAt: string | null; by: string | null;
  emailed: { to: string; at: string; times: number } | null; payer: { name: string; phone: string; email: string } | null; customer: { id: string; customerNo: string; name: string } | null;
};
type Start = { on: boolean; test: boolean; canMake: boolean; items: PayLink[]; owed: { id: string; description: string; currency: string; all: number; next: number }[]; payer: { name: string; phone: string; email: string } | null };
const STATE: Record<string, readonly [string, '' | 'ok' | 'go' | 'bad']> = { open: ['مستني الدفع', 'go'], recording: ['بيتسجّل', 'go'], paid: ['مدفوع', 'ok'], review: ['محتاج مراجعة', 'bad'], expired: ['انتهى', ''], cancelled: ['اتلغى', ''] };
export const WAITING = 'كل حاجة هنا جاهزة. اللينك هيشتغل أول ما نحط مفاتيح فواتيرك الحقيقية.';
const LINKS = '/api/v2/online-payments';
export const usePayLinks = (id: string, on = true) => useQuery<Start>(on ? `/api/v2/customers/${id}/payment-links` : null, { fresh: 15 });
const words = (o: PayLink) => `أهلاً ${o.payer?.name || ''}، هذا رابط دفع ${o.items.join('، ')} بمبلغ ${money(o.amount, o.currency)} من أكاديمية نبراس:\n${o.link}`;

// One link: where it stands, sharing it, sending it again, withdrawing it
export function LinkCard({ o, canMake, named }: { o: PayLink; canMake: boolean; named?: boolean }) {
  const { c } = useTheme();
  const { busy, run } = useRun();
  const [again, setAgain] = useState(false);
  const [t, k] = STATE[o.status] || STATE.open;
  const touch = [LINKS, ...(o.customer ? fileTouch(o.customer.id) : [])];
  const cancel = async () => { if (await ask({ t: 'تلغي اللينك؟', s: 'العميل مش هيقدر يدفع منه بعد كده.', yes: 'الغي اللينك', bad: true })) run('no', `${LINKS}/${o.id}/cancel`, { ok: 'اتلغى اللينك', touch }); };
  return (
    <View style={{ marginTop: 12, padding: 15, borderRadius: 18, backgroundColor: c.fld }}>
      <Rw g={8} style={{ justifyContent: 'space-between' }}><Rw g={6}><Tag t={t} k={k || undefined} />{o.test ? <Tag t="تجربة" /> : null}</Rw><T size={13} c="ink3">{ago(o.at, 'ar', true)}</T></Rw>
      {named && o.customer ? <Row icon="user-round" t={o.customer.name} s={ltr(o.customer.customerNo)} onPress={() => openFileOf(o.customer!.id, 'financial')} /> : null}
      <Rw g={10} style={{ marginTop: 10 }}><F1><T f="b" lines={2}>{o.items.join('، ')}</T></F1><T f="d">{money(o.amount, o.currency)}</T></Rw>
      <T size={13.5} lh={22} c="ink3" style={{ marginTop: 4 }}>{[o.by, o.status === 'paid' && o.paidAt ? `اتدفع ${date(o.paidAt)}` : o.status === 'open' ? `شغال لحد ${date(o.dueAt)}` : ''].filter(Boolean).join(' · ')}</T>
      {o.emailed ? <T size={13.5} lh={22} c="ink3">{`اتبعت بالإيميل ${ago(o.emailed.at, 'ar', true)}`}{o.emailed.to ? ` على ${ltr(o.emailed.to)}` : ''}</T> : null}
      <Rw g={8} style={{ marginTop: 12, flexWrap: 'wrap' }}>
        {o.link ? <><Btn sm t="شارك اللينك" icon="share-2" onPress={() => share(words(o))} /><Btn sm k="l" t="نسخ" onPress={() => copy(o.link, 'اتنسخ اللينك')} /></> : null}
        {canMake && o.status === 'open' ? <Btn sm k="l" t={o.emailed ? 'ابعت الإيميل تاني' : 'ابعته بالإيميل'} onPress={() => setAgain(true)} /> : null}
        {o.status !== 'paid' && o.status !== 'review' ? <Btn sm k="l" t="اتأكد من الدفع" loading={busy === 'ck'} onPress={() => run<{ item: PayLink }>('ck', `${LINKS}/${o.id}/check`, { touch })} /> : null}
        {canMake && o.status === 'open' ? <Btn sm k="l" t="الغي اللينك" loading={busy === 'no'} onPress={cancel} /> : null}
      </Rw>
      {again ? <MailAgain o={o} onClose={() => setAgain(false)} touch={touch} /> : null}
    </View>
  );
}
function MailAgain({ o, onClose, touch }: { o: PayLink; onClose: () => void; touch: string[] }) {
  const { busy, run } = useRun();
  const [email, setEmail] = useState(o.emailed?.to || o.payer?.email || '');
  const send = async () => { if (await run('m', `${LINKS}/${o.id}/email`, { body: { email: email.trim() }, ok: 'اتبعت الإيميل', touch })) onClose(); };
  return <Sheet open onClose={onClose} t="ابعت اللينك بالإيميل" foot={<Btn t="ابعت" onPress={send} loading={busy === 'm'} disabled={!/^\S+@\S+\.\S{2,}$/.test(email.trim())} style={{ flex: 1 }} />}><Fields><Field label="الإيميل" need type="email" value={email} onChange={setEmail} /></Fields></Sheet>;
}

export function PayLinkSheet({ who, onClose }: { who: { id: string; name: string }; onClose: () => void }) {
  const q = usePayLinks(who.id);
  const d = q.data;
  const [made, setMade] = useState<{ item: PayLink; emailed: boolean | null } | null>(null);
  if (made) return (
    <Sheet open onClose={onClose} t="لينك الدفع جاهز" s={who.name} foot={<><Btn t="شارك اللينك" icon="share-2" onPress={() => share(words(made.item))} style={{ flex: 1 }} /><Btn k="s" t="نسخ" onPress={() => copy(made.item.link, 'اتنسخ اللينك')} style={{ width: 96 }} /></>}>
      {made.emailed === true ? <Row icon="circle-check" k="ok" t="اتبعت للعميل بالإيميل" s={ltr(made.item.emailed?.to || '')} arrow={false} /> : made.emailed === false ? <Note icon="message-circle-warning">اللينك اتعمل، بس الإيميل ما اتبعتش. شاركه مع العميل، أو ابعت الإيميل تاني من صفحة فلوسه.</Note> : null}
      <Row icon="credit-card" t={money(made.item.amount, made.item.currency)} s={made.item.items.join('، ')} arrow={false} />
      <T size={14.5} lh={24} c="ink2" style={{ marginTop: 8 }}>{`أول ما العميل يدفع هيوصلك تنبيه، والدفعة هتتسجّل لوحدها. اللينك شغال لحد ${date(made.item.dueAt)}.`}</T>
    </Sheet>
  );
  if (!d || !d.canMake) return <Sheet open onClose={onClose} t="لينك دفع" s={who.name}>{d ? <T c="ink2">صلاحيتك مش بتسمح بعمل لينك للعميل ده.</T> : q.error ? <Fail e={q.error} retry={q.reload} /> : <Loading h={220} />}</Sheet>;
  return <Make who={who} d={d} onClose={onClose} onMade={setMade} />;
}
function Make({ who, d, onClose, onMade }: { who: { id: string; name: string }; d: Start; onClose: () => void; onMade: (r: { item: PayLink; emailed: boolean | null }) => void }) {
  const { busy, run } = useRun();
  const [kind, setKind] = useState<'charge' | 'program'>(d.owed.length ? 'charge' : 'program');
  const [f, set] = useState({ charge: d.owed[0]?.id || '', amount: d.owed[0] ? String(d.owed[0].next) : '', program: '', price: '', discount: '' });
  const [p, setP] = useState({ name: d.payer?.name || who.name, phone: d.payer?.phone || '', email: d.payer?.email || '' });
  const [mail, setMail] = useState(true);
  const programs = useQuery<{ items: { _id: string; titleAr: string; price?: number; pdfPrice?: number; discountPercent?: number; currency?: string }[] }>(kind === 'program' ? '/api/v2/programs?limit=300' : null, { fresh: 600 });
  const ch = d.owed.find((x) => x.id === f.charge);
  const prog = programs.data?.items.find((x) => x._id === f.program);
  const full = sitePrice(prog), pdf = (prog?.pdfPrice || 0) > 0 ? sitePrice(prog, true) : 0;
  const cur = kind === 'charge' ? ch?.currency || 'SAR' : prog?.currency || 'SAR';
  const due = kind === 'charge' ? amountOf(f.amount) : Math.round((amountOf(f.price) - amountOf(f.discount)) * 100) / 100;
  const okMail = /^\S+@\S+\.\S{2,}$/.test(p.email.trim());
  const ready = d.on && due > 0 && p.name.trim().length > 1 && (kind === 'charge' ? !!ch && due <= ch.all : !!prog) && (mail ? okMail : !p.email.trim() || okMail);
  const save = async () => {
    const r = await run<{ item: PayLink; emailed: boolean | null }>('mk', '/api/v2/payment-links', { body: { customer: who.id, ...(kind === 'charge' ? { charge: f.charge, amount: due } : { program: f.program, amount: due, currency: cur }), payer: { name: p.name.trim(), phone: p.phone, email: p.email.trim() }, email: mail }, touch: [LINKS, ...fileTouch(who.id)] });
    if (r) onMade(r);
  };
  return (
    <Sheet open onClose={onClose} t="لينك دفع" s={who.name} full foot={<Btn t={mail ? 'اعمل اللينك وابعته' : 'اعمل اللينك'} onPress={save} loading={busy === 'mk'} disabled={!ready} style={{ flex: 1 }} />}>
      <Fields>
        {d.on ? null : <Note>{WAITING}</Note>}
        {d.owed.length ? <Seg at={kind} onPick={setKind} items={[{ k: 'charge', t: 'مبلغ مستحق عليه' }, { k: 'program', t: 'برنامج جديد' }]} /> : null}
        {kind === 'charge' ? (
          <>
            {d.owed.length > 1 ? <Select label="المستحق" value={f.charge} onChange={(charge) => set({ ...f, charge, amount: String(d.owed.find((x) => x.id === charge)?.next || '') })} items={d.owed.map((x) => ({ k: x.id, t: x.description, s: money(x.all, x.currency) }))} /> : <Row icon="receipt-text" t={ch?.description || ''} s={`المتبقي ${money(ch?.all || 0, cur)}`} arrow={false} />}
            <View><Num label={`المبلغ (${curName(cur)})`} need value={f.amount} onChange={(amount) => set({ ...f, amount })} /><T size={13.5} lh={22} c={ch && due > ch.all ? 'bad' : 'ink3'} style={{ marginTop: 6 }}>{ch && due > ch.all ? `أكتر من المتبقي عليه: ${money(ch.all, cur)}` : 'مكتوب القسط الجاي، وتقدر تغيّره لأي مبلغ لحد المتبقي.'}</T></View>
          </>
        ) : (
          <>
            <Select label="البرنامج" need search placeholder={programs.data ? 'اختار البرنامج' : 'لحظة…'} value={f.program} onChange={(program) => { const v = sitePrice(programs.data?.items.find((x) => x._id === program)); set({ ...f, program, price: v > 0 ? String(v) : '', discount: '' }); }} items={(programs.data?.items || []).map((x) => ({ k: x._id, t: x.titleAr }))} />
            {pdf > 0 ? <Select label="السعر" value={f.price} onChange={(price) => set({ ...f, price })} items={[{ k: String(full), t: `بالشهادة الورقية: ${money(full, cur)}` }, { k: String(pdf), t: `بشهادة PDF: ${money(pdf, cur)}` }]} /> : null}
            <Rw g={12} style={{ alignItems: 'flex-end' }}>{pdf > 0 ? null : <Num label="السعر" need fixed={full > 0} value={f.price} onChange={(price) => set({ ...f, price })} />}<Num label="الخصم" hint="اختياري" value={f.discount} onChange={(discount) => set({ ...f, discount })} /></Rw>
            {prog ? <T size={14} lh={23} c="ink3">{`المطلوب ${money(due > 0 ? due : 0, cur)}. أول ما يدفع بيتسجّل في البرنامج والمبلغ ده مدفوع بالكامل.`}</T> : null}
          </>
        )}
        <Cl g={14}>
          <View><T v="h3">بيانات العميل على اللينك</T><T size={13.5} lh={22} c="ink3">متاخدة من ملفه. لو عدلتها هنا، التعديل بيبقى في اللينك ده بس.</T></View>
          <Field label="الاسم" need value={p.name} onChange={(name) => setP({ ...p, name })} maxLength={120} />
          <Phone label="الموبايل" value={p.phone} onChange={(phone) => setP((x) => ({ ...x, phone }))} />
          <Field label="الإيميل" need={mail} type="email" value={p.email} onChange={(email) => setP({ ...p, email })} maxLength={160} />
        </Cl>
        <Toggle icon="mail" t="ابعته للعميل بإيميل رسمي" s="من أكاديمية نبراس، على الإيميل اللي فوق" on={mail} onChange={setMail} />
      </Fields>
    </Sheet>
  );
}
