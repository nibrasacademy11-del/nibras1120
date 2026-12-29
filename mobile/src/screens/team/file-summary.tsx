// The first tab of a customer's file: the next follow-up, where they stand, how to reach them, whose they are
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Field, Fields, Gap, Ib, Link, Loading, Note, Row, Sheet, T, Tag } from '@/kit';
import { ago, count, date, ltr, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { copy } from '@/lib/share';
import { SOURCES, sums, total, useRun, useTeam, when, type Customer, type Sum } from '@/lib/team';
import { timelineSource } from '@/lib/timeline';
import { H, Line, Two } from './parts';
import { PasswordSheet } from './account-sheets';
import { WhySheet } from './sheets';

type Summary = { lastContactAt: string | null; nextFollowUpAt: string | null; programs: { _id: string; titleAr: string; progress: { done: number; target: number } }[]; attendance: { group: string; held: number; attended: number; rate: number }[]; money: { paid: Sum[]; owed: Sum[]; overdue: Sum[]; maxDaysLate: number }; certificates: { issued: number }; tasks: number; complaints: number };
export function FileSummary({ x, onLog, onMove, onMoney, onPrograms }: { x: Customer; onLog: () => void; onMove?: () => void; onMoney: () => void; onPrograms: () => void }) {
  const { can } = useTeam();
  const q = useQuery<Summary>(`/api/v2/customers/${x.id}/summary`, { fresh: 20 });
  const s = q.data;
  const [acc, setAcc] = useState(false);
  const [id, setId] = useState(false);
  const late = s ? total(s.money.overdue) : 0;
  const ct = x.contact || {};
  const { busy, run } = useRun();
  const [shown, setShown] = useState<{ nationalId?: string; passport?: string } | null>(null);
  const I = x.identity || {};
  return (
    <View>
      {!s ? <Loading h={90} /> : (
        <>
          <Line icon="calendar-clock" t={s.nextFollowUpAt ? 'المتابعة الجاية' : 'مفيش متابعة جاية'} s={s.nextFollowUpAt ? when(s.nextFollowUpAt) : s.lastContactAt ? `آخر تواصل ${ago(s.lastContactAt, 'ar', true)}` : 'لسه محدش كلمه'} end={x.permissions.canEdit ? <Link t={s.nextFollowUpAt ? 'تغيير' : 'حدّد'} onPress={onLog} /> : null} />
          {s.money.paid.length || s.money.owed.length || s.attendance.length ? <Two items={[
            ...(s.money.paid.length || s.money.owed.length ? [{ t: 'المدفوع', n: sums(s.money.paid), s: late ? `متأخر ${sums(s.money.overdue)}` : s.money.owed.length ? `فاضل ${sums(s.money.owed)}` : 'سدّد بالكامل', hot: late > 0, onPress: onMoney }] : []),
            ...(s.attendance.length ? [{ t: 'الحضور', n: `${num(s.attendance[0].rate)}%`, s: `${num(s.attendance[0].attended)} من ${num(s.attendance[0].held)} محاضرات`, onPress: onPrograms }] : []),
          ]} /> : null}
          {s.complaints ? <><Gap h={12} /><Note icon="message-circle-warning">{`عنده ${count(s.complaints, ['شكوى مفتوحة', 'شكوتين مفتوحين', 'شكاوى مفتوحة', 'شكوى مفتوحة'])}.`}</Note></> : null}
        </>
      )}
      <H t="بيانات التواصل" />
      {!x.permissions.sections.contact ? <T c="ink3">مخفية حسب صلاحيتك.</T> : (
        <>
          {ct.phone ? <Row icon="phone" t={ltr(ct.phone)} s="الموبايل" arrow={false} end={<Ib n="copy" s={20} label="نسخ الرقم" onPress={() => copy(ct.phone!, 'اتنسخ الرقم')} />} /> : <T c="ink3">مفيش رقم متسجل.</T>}
          {ct.whatsapp && ct.whatsapp !== ct.phone ? <Row glyph="wa" t={ltr(ct.whatsapp)} s="واتساب" arrow={false} end={<Ib n="copy" s={20} label="نسخ الرقم" onPress={() => copy(ct.whatsapp!, 'اتنسخ الرقم')} />} /> : null}
          {ct.phone2 ? <Row icon="phone" t={ltr(ct.phone2)} s="رقم تاني" arrow={false} /> : null}
          {ct.email ? <Row icon="mail" t={ltr(ct.email)} s="الإيميل" arrow={false} end={<Ib n="copy" s={20} label="نسخ الإيميل" onPress={() => copy(ct.email!, 'اتنسخ الإيميل')} />} /> : null}
          {x.country || ct.city ? <Row icon="map-pin" t={[x.country, ct.city].filter(Boolean).join('، ')} s={ct.job || undefined} arrow={false} /> : null}
        </>
      )}
      {I.nationalId || I.passport || x.permissions.canRevealIdentity ? <Row icon="lock-keyhole" t={I.nationalId || I.passport ? 'رقم الهوية' : 'الهوية مش متسجلة'} s={shown ? ltr(shown.nationalId || shown.passport || 'مش متسجل') : I.nationalId ? ltr(I.nationalId) : I.passport ? ltr(I.passport) : 'مفيش رقم هوية أو جواز'} arrow={false} end={x.permissions.canRevealIdentity && (I.nationalId || I.passport) && !shown ? <Link t="إظهار" onPress={() => setId(true)} /> : null} /> : null}
      <Row icon="user-round" t={x.owner?.name || 'من غير موظف'} s="الموظف المسؤول" onPress={onMove} arrow={false} end={onMove ? <Tag t={x.owner ? 'نقل' : 'سلّمه'} /> : null} />
      {can('customers.view') ? <Account x={x} open={acc} setOpen={setAcc} /> : null}
      <Row icon="globe" t={SOURCES[x.source || ''] || 'مش متسجل'} s={['جه منين', x.sourceDetail ? timelineSource(x.sourceDetail) : '', x.registeredAt ? `اتسجّل ${date(x.registeredAt)}` : ''].filter(Boolean).join(' · ')} arrow={false} />
      <WhySheet open={id} onClose={() => setId(false)} t="إظهار رقم الهوية" s="السبب بيتسجّل في سجل العمليات." yes="أظهر الرقم" bad={false} busy={busy === 'id'} onYes={async (reason) => {
        const r = await run<{ nationalId?: string; passport?: string }>('id', `/api/v2/customers/${x.id}/reveal-identity`, { body: { reason } });
        if (r) { setShown(r); setId(false); } return r;
      }} />
    </View>
  );
}

// The customer's own account on the website and the app
type Acc = { account: { _id: string; name: string; email: string; status: string; lastLoginAt: string | null; tempPassword?: string } | null; canReset: boolean; canCreate: boolean; email?: string };
function Account({ x, open, setOpen }: { x: Customer; open: boolean; setOpen: (o: boolean) => void }) {
  const q = useQuery<Acc>(`/api/v2/customers/${x.id}/account`, { fresh: 60 });
  const { busy, run } = useRun();
  const { big } = useTeam();
  const [word, setWord] = useState(false);
  const a = q.data?.account;
  const [email, setEmail] = useState<string | null>(null);
  const [pass, setPass] = useState('');
  const mail = email ?? (q.data?.email || x.contact?.email || '');
  const [made, setMade] = useState('');
  const again = [`/api/v2/customers/${x.id}`];
  const reset = async () => { const r = await run<any>('acc', `/api/v2/customer-accounts/${a?._id}/reset-password`, { ok: 'اتعملت كلمة مرور جديدة', touch: again }); if (r) setMade(r.password || r.tempPassword || r.account?.tempPassword || ''); };
  const create = async () => { const r = await run<any>('acc', `/api/v2/customers/${x.id}/account`, { body: { email: mail.trim(), password: pass || undefined }, ok: 'اتعمل حساب العميل', touch: again }); if (r) { setMade(r.password || r.tempPassword || r.account?.tempPassword || pass); setPass(''); } };
  if (!q.data) return <Row icon="smartphone" t="حساب العميل" s={q.error ? 'مش ظاهر حسب صلاحيتك' : 'لحظة…'} arrow={false} />;
  return (
    <>
      <Row icon="smartphone" t="حساب العميل على الموقع والتطبيق" s={a ? (a.lastLoginAt ? `آخر دخول ${ago(a.lastLoginAt, 'ar', true)}` : 'الحساب جاهز، ولسه ما دخلش') : 'لسه ما اتعملش'} onPress={a || q.data.canCreate ? () => setOpen(true) : undefined} arrow={!!a || q.data.canCreate} />
      <Sheet open={open} onClose={() => { setOpen(false); setMade(''); }} t="حساب العميل" s="يدخل بنفس الحساب على الموقع والتطبيق."
        foot={a ? (big ? <Btn k="s" t="كلمة المرور" onPress={() => { setOpen(false); setTimeout(() => setWord(true), 260); }} style={{ flex: 1 }} /> : q.data.canReset ? <Btn k="s" t="كلمة مرور جديدة" onPress={reset} loading={busy === 'acc'} style={{ flex: 1 }} /> : undefined) : <Btn t="اعمل الحساب" onPress={create} loading={busy === 'acc'} disabled={!/^\S+@\S+\.\S+$/.test(mail.trim())} style={{ flex: 1 }} />}>
        {a ? (
          <>
            <Row icon="mail" t={ltr(a.email)} s="الإيميل" arrow={false} end={<Ib n="copy" s={20} label="نسخ" onPress={() => copy(a.email, 'اتنسخ الإيميل')} />} />
            {made || a.tempPassword ? <Row icon="lock-keyhole" k="go" t={ltr(made || a.tempPassword!)} s="كلمة مرور مؤقتة، يغيّرها بعد أول دخول" arrow={false} end={<Ib n="copy" s={20} label="نسخ" onPress={() => copy(made || a.tempPassword!, 'اتنسخت كلمة المرور')} />} /> : null}
          </>
        ) : <Fields><Field label="الإيميل" need ltr type="email" value={mail} onChange={setEmail} /><Field label="كلمة المرور" hint="سيبها فاضية ونعملها إحنا" ltr value={pass} onChange={setPass} /></Fields>}
      </Sheet>
      <PasswordSheet who={word && a ? { id: a._id, name: a.name || x.name } : null} onClose={() => setWord(false)} />
    </>
  );
}
