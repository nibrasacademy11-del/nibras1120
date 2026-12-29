// For the chairman and the executive manager alone (29 Dec 2026): the password of any account, and
// deleting a customer, or only their website account, for good. The server checks both again.
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Cl, Field, Fields, Ib, Link, Loading, Fail, Note, Option, Row, Rw, Sheet, T, Toggle, useTheme } from '@/kit';
import { date, ltr, money, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { copy } from '@/lib/share';
import { fileTouch, go, useRun } from '@/lib/team';

type Kept = { kept: boolean; password?: string; mustChange?: boolean; at?: string | null; by?: string };
export function PasswordSheet({ who, onClose }: { who: { id: string; name: string } | null; onClose: () => void }) {
  return who ? <Password key={who.id} who={who} onClose={onClose} /> : null;
}
function Password({ who, onClose }: { who: { id: string; name: string }; onClose: () => void }) {
  const { busy, run } = useRun();
  const [now, setNow] = useState<Kept | null>(null);
  const [text, setText] = useState('');
  const [must, setMust] = useState(false);
  const [done, setDone] = useState<{ email: string; password: string; mustChange: boolean } | null>(null);
  const url = `/api/v2/users/${who.id}/password`;
  const word = text.trim();
  const show = async () => { const r = await run<Kept>('show', `${url}/show`); if (r) setNow(r); };
  const suggest = async () => { const r = await run<{ password: string }>('idea', '/api/v2/password-idea'); if (r) setText(r.password); };
  const save = async () => { const r = await run<{ email: string; mustChange: boolean }>('save', url, { body: { password: word, mustChange: must }, ok: 'اتغيرت كلمة المرور', touch: ['/api/v2/customers/', '/api/v2/accounts'] }); if (r) setDone({ ...r, password: word }); };
  if (done) return (
    <Sheet open onClose={onClose} t="كلمة المرور اتغيرت" s={who.name} foot={<Btn t="تمام" onPress={onClose} style={{ flex: 1 }} />}>
      <Pass t={done.password} s="كلمة المرور الجديدة، بلّغه بيها" />
      <Row icon="mail" t={ltr(done.email)} s="الإيميل اللي بيدخل بيه" arrow={false} />
      <T size={14} lh={23} c="ink3" style={{ marginTop: 8 }}>{done.mustChange ? 'أول ما يدخل بيها هيتطلب منه يختار كلمة خاصة بيه.' : 'هتفضل شغالة لحد ما يغيّرها، وتقدر تشوفها تاني من هنا.'}</T>
    </Sheet>
  );
  return (
    <Sheet open onClose={onClose} t="كلمة المرور" s={who.name} foot={<Btn t="احفظ كلمة المرور" onPress={save} loading={busy === 'save'} disabled={word.length < 8 || word.length > 64} style={{ flex: 1 }} />}>
      {now?.kept ? <Pass t={now.password || ''} s={[now.mustChange ? 'كلمة مؤقتة، هيغيّرها أول ما يدخل' : 'اتعملت من البوابة', now.by, now.at ? date(now.at) : ''].filter(Boolean).join(' · ')} />
        : now ? <Note icon="lock-keyhole">اختارها بنفسه، فمحدش يقدر يشوفها ولا السيستم نفسه. لو محتاج كلمة تعرفها، اكتب واحدة جديدة من تحت.</Note>
        : <Row icon="lock-keyhole" t="••••••••••" s="كلمة المرور الحالية" arrow={false} end={<Link t={busy === 'show' ? 'لحظة…' : 'إظهار'} onPress={show} />} />}
      <Fields>
        <View>
          <Field label="كلمة مرور جديدة" hint="من 8 لـ 64 حرف أو رقم" ltr value={text} onChange={setText} maxLength={64} autoComplete="off" />
          <Rw style={{ marginTop: 10 }}><Btn sm k="s" t="اقترح كلمة" onPress={suggest} loading={busy === 'idea'} /></Rw>
        </View>
        <Toggle icon="refresh-cw" t="خليه يختار كلمة خاصة بيه" s="أول ما يدخل بالكلمة دي" on={must} onChange={setMust} />
        <T size={14} lh={23} c="ink3">الكلمة القديمة هتبطل على طول، وهيخرج من كل الأجهزة، وهيوصله إيميل إن كلمته اتغيرت من غير الكلمة نفسها.</T>
      </Fields>
    </Sheet>
  );
}
const Pass = ({ t, s }: { t: string; s: string }) => <Row icon="lock-keyhole" k="go" t={ltr(t)} s={s} arrow={false} end={<Ib n="copy" s={20} label="نسخ كلمة المرور" onPress={() => copy(t, 'اتنسخت كلمة المرور')} />} />;

// ---------------------------------------------------------------- deleting for good
type Money = { currency: string; amount: number };
type Preview = { customerNo: string; name: string; email: string; account: { id: string; email: string; staff: boolean } | null; goes: Record<string, number>; stays: Record<string, number>; owed: Money[]; waiting: string[] };
const COUNTS: Record<string, string> = { documents: 'المستندات', notes: 'الملاحظات', contacts: 'المكالمات والرسائل', programs: 'برامج شغالة هتتقفل', receipts: 'إيصالات في حسابات الأكاديمية', certificates: 'شهادات صادرة' };
const lines = (o: Record<string, number>) => Object.entries(o).filter(([, n]) => n > 0).map(([k, n]) => `${COUNTS[k] || k}: ${num(n)}`);

// customer: the file; without one, the account stands alone and is all there is to delete
export function DeleteSheet({ customer, account, onClose, onDone }: { customer?: string; account?: { id: string; email: string; name: string }; onClose: () => void; onDone: (what: 'all' | 'account') => void }) {
  const q = useQuery<Preview>(customer ? `/api/v2/customers/${customer}/deletion` : null, { fresh: 0 });
  const { busy, run } = useRun();
  const d = q.data;
  const acc = d ? d.account : account;
  const choose = !!d && !!acc && !(acc as { staff?: boolean }).staff;
  const [picked, pick] = useState<'' | 'all' | 'account'>('');
  const [f, set] = useState({ reason: '', confirm: '', tell: false });
  const what = choose ? picked : customer ? 'all' : 'account';
  const key = d ? d.customerNo : acc?.email || '';
  const typed = !!key && f.confirm.trim().toUpperCase() === key.toUpperCase();
  const stopped = what === 'all' && !!d?.waiting.length;
  const to = d && what === 'all' ? d.email : acc?.email;
  const save = async () => {
    const r = await run('del', what === 'account' ? `/api/v2/customer-accounts/${acc?.id}/delete` : `/api/v2/customers/${customer}/delete`, {
      body: { confirm: f.confirm, reason: f.reason.trim(), tellCustomer: f.tell }, ok: what === 'all' ? 'العميل اتحذف نهائياً' : 'حساب الموقع اتحذف', touch: [...(customer ? fileTouch(customer) : []), '/api/v2/customers', '/api/v2/accounts'],
    });
    if (r) onDone(what as 'all' | 'account');
  };
  const ready = !customer || !!d;
  return (
    <Sheet open onClose={onClose} t="حذف نهائي" s={d?.name || account?.name} full foot={ready && !stopped ? <Btn k="r" t="احذف نهائياً" onPress={save} loading={busy === 'del'} disabled={!what || !typed || !f.reason.trim()} style={{ flex: 1 }} /> : undefined}>
      {!ready ? (q.error ? <Fail e={q.error} retry={q.reload} /> : <Loading h={220} />) : (
        <Fields>
          {choose ? (
            <Cl g={9}>
              <Option on={what === 'all'} t="العميل كله" s="ملفه في الـ CRM وكل اللي فيه، وحسابه على الموقع والتطبيق." onPress={() => pick('all')} />
              <Option on={what === 'account'} t="حساب الموقع بس" s="ملفه يفضل زي ما هو، ويقدر يفتح حساب جديد بنفس الإيميل." onPress={() => pick('account')} />
            </Cl>
          ) : null}
          {what === 'all' && d ? (
            <>
              {(d.account as { staff?: boolean } | null)?.staff ? <Note>حساب الموقع المربوط بالملف ده حساب موظف، فمش هيتمسح. هيتمسح ملف العميل بس.</Note> : null}
              <List t="هيتمسح" bad l={['الاسم والموبايل والإيميل والهوية وكل بياناته', ...(choose ? [`حسابه على الموقع: ${ltr(acc!.email)}`] : []), ...lines(d.goes)]} />
              <List t="هيفضل" l={lines(d.stays).length ? lines(d.stays) : ['ولا حاجة']} s={lines(d.stays).length ? 'الإيصالات بتفضل برقم العميل بس من غير اسمه، والشهادة بتفضل عشان تتراجع على الموقع.' : ''} />
              {d.owed.length ? <Note icon="credit-card">{`عليه ${d.owed.map((o) => money(o.amount, o.currency)).join(' + ')} لسه ما اتدفعتش. هتتشال من المستحقات مع الحذف.`}</Note> : null}
              {d.waiting.map((w) => <Note key={w} icon="message-circle-warning">{w.split(' / ')[0]}</Note>)}
              {stopped ? <Btn k="s" t="افتح الصفحة المالية" onPress={() => { onClose(); setTimeout(() => go(`/team/customer/${customer}?tab=financial`), 260); }} /> : null}
            </>
          ) : null}
          {what === 'account' ? <Note>{`حساب ${ltr(acc?.email || '')} هيتمسح ومش هيعرف يدخل بيه. ${customer ? 'ملفه وبرامجه وفلوسه زي ما هي.' : 'ملفه في الـ CRM، لو موجود، زي ما هو.'}`}</Note> : null}
          {what && !stopped ? (
            <>
              <Field label="سبب الحذف" need value={f.reason} onChange={(reason) => set({ ...f, reason })} maxLength={300} />
              <Field label={d ? `للتأكيد اكتب رقم العميل: ${ltr(key)}` : `للتأكيد اكتب الإيميل: ${ltr(key)}`} ltr value={f.confirm} onChange={(confirm) => set({ ...f, confirm })} autoComplete="off" />
              {to ? <Toggle icon="mail" t="ابعت له إيميل إن حسابه اتحذف" s={ltr(to)} on={f.tell} onChange={(tell) => set({ ...f, tell })} /> : null}
              <T f="b" c="bad">الحذف نهائي ومفيش رجوع فيه.</T>
            </>
          ) : null}
        </Fields>
      )}
    </Sheet>
  );
}
function List({ t, l, s, bad }: { t: string; l: string[]; s?: string; bad?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ padding: 15, borderRadius: 17, backgroundColor: c.fld }}>
      <T v="h3" c={bad ? 'bad' : 'ink'}>{t}</T>
      {l.map((x) => <T key={x} size={14.5} lh={25} c="ink2">{x}</T>)}
      {s ? <T size={13.5} lh={22} c="ink3" style={{ marginTop: 4 }}>{s}</T> : null}
    </View>
  );
}
