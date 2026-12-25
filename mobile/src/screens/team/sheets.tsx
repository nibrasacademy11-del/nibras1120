// What rises from the bottom when the team records something: a call, a message, a task, a reason.
// Each one is given what it is about and closes itself when the server has kept it.
import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Btn, Chip, DateField, Empty, Field, Fields, Find, Gap, Label, Loading, Row, Rw, Select, Sheet, T, TimeField, buzz, toast } from '@/kit';
import { addDays, dayKey, moment, near, norm, time, todayKey } from '@/lib/format';
import { touch, useQuery } from '@/lib/query';
import { OUTCOMES, SECTIONS, fileTouch, roleName, useRun, useStaff, useTeam, type Person, type Task } from '@/lib/team';
import { openUrl } from '../talk';
import { Ini } from './parts';

type Open = { open: boolean; onClose: () => void };
export type Who = { id: string; name: string };
export const Chips = <K extends string>({ items, at, onPick }: { items: readonly (readonly [K, string])[]; at?: K | null; onPick: (k: K) => void }) => (
  <Rw g={8} style={{ flexWrap: 'wrap' }}>{items.map(([k, t]) => <Chip key={k} t={t} on={at === k} onPress={() => onPick(k)} />)}</Rw>
);
// When: tomorrow, three days, a week, or a day that is chosen; then the hour
export function When({ label, value, onChange, none }: { label: string; value: string; onChange: (iso: string) => void; none?: boolean }) {
  const [own, setOwn] = useState(false);
  const d = value ? dayKey(value) : '', h = value ? new Date(new Date(value).getTime() + 3 * 3600e3).toISOString().slice(11, 16) : '16:00';
  const quick = [[todayKey(), 'النهارده'], [addDays(todayKey(), 1), 'بكرة'], [addDays(todayKey(), 3), 'بعد 3 أيام'], [addDays(todayKey(), 7), 'بعد أسبوع']] as const;
  const put = (x: string, t = h) => onChange(moment(x, t).toISOString());
  return (
    <View>
      <Label t={label} />
      <Chips at={own ? 'own' : d || 'none'} items={[...(none ? [['none', 'من غير موعد'] as const] : []), ...quick, ['own', 'يوم تاني']]} onPick={(k) => { setOwn(k === 'own'); if (k === 'none') onChange(''); else if (k !== 'own') put(k); else if (!d) put(addDays(todayKey(), 2)); }} />
      {value ? <Rw g={12} style={{ marginTop: 12, alignItems: 'flex-end' }}>{own ? <DateField style={{ flex: 1 }} label="اليوم" value={d} min={todayKey()} onChange={(x) => put(x)} /> : null}<TimeField style={{ flex: 1 }} label="الساعة" value={h} onChange={(t) => put(d, t)} /></Rw> : null}
    </View>
  );
}

// ---------------------------------------------------------------- a call, or any contact with the customer
export function LogSheet({ open, onClose, who, followups = [] }: Open & { who: Who; followups?: { id: string; __v: number }[] }) {
  const { busy, run } = useRun();
  const [f, set] = useState({ channel: 'call', outcome: '', summary: '', next: '' });
  const save = async () => {
    const r = await run('log', `/api/v2/customers/${who.id}/communications`, { body: { channel: f.channel, direction: 'outbound', outcome: f.outcome, summary: f.summary.trim(), followUpAt: f.next || undefined } });
    if (!r) return;
    // the follow-up that was due is this call: it is closed with what was said
    for (const x of followups) await run('log', `/api/v2/tasks/${x.id}`, { method: 'PUT', body: { __v: x.__v, status: 'done', result: f.summary.trim() } });
    touch(...fileTouch(who.id), '/api/v2/tasks');
    toast(f.next ? `اتسجل، والمتابعة ${near(f.next, 'ar', true)} ${time(f.next)}` : 'اتسجل في ملف العميل');
    set({ channel: 'call', outcome: '', summary: '', next: '' });
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} t="سجّل تواصل" s={who.name} foot={<Btn t="حفظ" onPress={save} loading={busy === 'log'} disabled={!f.outcome && !f.summary.trim()} style={{ flex: 1 }} />}>
      <Fields>
        <Chips at={f.channel} onPick={(channel) => set({ ...f, channel })} items={[['call', 'مكالمة'], ['whatsapp', 'واتساب'], ['meeting', 'مقابلة'], ['email', 'إيميل'], ['other', 'أخرى']]} />
        <View><Label t="النتيجة" /><Chips at={f.outcome} onPick={(outcome) => set({ ...f, outcome })} items={OUTCOMES} /></View>
        <Field label="اللي اتقال" lines={3} value={f.summary} onChange={(summary) => set({ ...f, summary })} placeholder="سطرين يكفوا" />
        <When label="المتابعة الجاية" none value={f.next} onChange={(next) => set({ ...f, next })} />
      </Fields>
    </Sheet>
  );
}

// ---------------------------------------------------------------- a ready WhatsApp message, or their own words
export function WaSheet({ open, onClose, who, first }: Open & { who: Who; first?: string }) {
  const q = useQuery<{ items: { key: string; titleAr: string; text: string }[] }>(open ? '/api/v2/whatsapp-templates' : null, { fresh: 600 });
  const { busy, run } = useRun();
  const [own, setOwn] = useState(false);
  const [text, setText] = useState(first || '');
  const send = async (body: object, key: string) => {
    const r = await run<{ link: string }>(key, `/api/v2/customers/${who.id}/whatsapp`, { body, touch: fileTouch(who.id) });
    if (r?.link) { onClose(); setOwn(false); openUrl(r.link); }
  };
  return (
    <Sheet open={open} onClose={() => { setOwn(false); onClose(); }} t={own ? 'رسالة بكلامك' : 'رسائل جاهزة'} s={who.name} foot={own ? <Btn t="افتح واتساب" glyph="wa" onPress={() => send({ text }, 'own')} loading={busy === 'own'} disabled={!text.trim()} style={{ flex: 1 }} /> : undefined}>
      {own ? <Field lines={5} value={text} onChange={setText} placeholder="اكتب الرسالة، وهتتفتح في واتساب جاهزة للإرسال" autoFocus /> : !q.data ? <Loading h={160} /> : (
        <>
          {q.data.items.map((x) => <Row key={x.key} icon="file-text" k="ok" t={x.titleAr} s={x.text} slines={1} onPress={() => (busy ? undefined : send({ template: x.key }, x.key))} />)}
          <Row icon="pencil" t="رسالة بكلامك" onPress={() => setOwn(true)} />
        </>
      )}
    </Sheet>
  );
}
export function MailSheet({ open, onClose, who }: Open & { who: Who }) {
  const { busy, run } = useRun();
  const [f, set] = useState({ subject: 'بخصوص تسجيلك في أكاديمية نبراس', text: '' });
  const send = async () => { if (await run('mail', `/api/v2/customers/${who.id}/email`, { body: f, ok: 'اتبعت الإيميل للعميل', touch: fileTouch(who.id) })) { set({ ...f, text: '' }); onClose(); } };
  return (
    <Sheet open={open} onClose={onClose} t="إيميل للعميل" s={who.name} foot={<Btn t="ابعت" icon="send" onPress={send} loading={busy === 'mail'} disabled={!f.subject.trim() || !f.text.trim()} style={{ flex: 1 }} />}>
      <Fields><Field label="العنوان" value={f.subject} onChange={(subject) => set({ ...f, subject })} /><Field label="الرسالة" lines={6} value={f.text} onChange={(text) => set({ ...f, text })} /></Fields>
    </Sheet>
  );
}

// ---------------------------------------------------------------- people
// Everyone this person may give work or a customer to: an employee gives it to nobody else
export function useAssignable(on = true) {
  const { me, can, big, leads } = useTeam();
  const q = useStaff(on);
  return { q, items: useMemo(() => (q.data?.items || []).filter((x) => (big || leads || can('tasks.assign', 'all') ? true : x.id === me?.user.id)), [q.data, big, leads, can, me]) };
}
export function PersonSheet({ open, onClose, t, s, onPick, skip, busy, people }: Open & { t: string; s?: string; onPick: (p: Person) => void; skip?: string | null; busy?: string; people?: Person[] }) {
  const { q, items } = useAssignable(open);
  const [find, setFind] = useState('');
  const l = (people || items).filter((x) => x.id !== skip && norm(x.name).includes(norm(find)));
  return (
    <Sheet open={open} onClose={onClose} t={t} s={s}>
      {(people || items).length > 7 ? <Find value={find} onChange={setFind} placeholder="ابحث بالاسم" style={{ marginBottom: 6 }} /> : null}
      {!q.data ? <Loading h={160} /> : l.length ? l.map((x) => <Row key={x.id} lead={<Ini n={x.name} />} t={x.name} s={busy === x.id ? 'لحظة…' : roleName(x.role)} onPress={() => { if (!busy) onPick(x); }} arrow={false} />) : <Empty icon="users-round" t="مفيش حد بالاسم ده" top={20} />}
    </Sheet>
  );
}
// A customer goes to another employee, with the reason that is kept in the file
export function MoveSheet({ open, onClose, who, from, done }: Open & { who: Who; from?: string | null; done?: () => void }) {
  const { busy, run } = useRun();
  const [to, setTo] = useState<Person | null>(null);
  const [why, setWhy] = useState('');
  const save = async () => {
    if (!to) return;
    if (await run('move', `/api/v2/customers/${who.id}/transfer`, { body: { to: to.id, reason: why.trim() }, ok: `العميل بقى مع ${to.name}، ووصله تنبيه`, touch: [...fileTouch(who.id), '/api/v2/web-orders'] })) { setTo(null); setWhy(''); onClose(); done?.(); }
  };
  if (!to) return <PersonSheet open={open} onClose={onClose} t={from ? 'انقل العميل لموظف تاني' : 'العميل يبقى مع مين؟'} s={who.name} onPick={setTo} skip={from} />;
  return (
    <Sheet open={open} onClose={() => { setTo(null); onClose(); }} t={`لـ ${to.name}`} s="الموظف الجديد يوصله تنبيه، والسجل كله يفضل زي ما هو." foot={<Btn t="انقل العميل" onPress={save} loading={busy === 'move'} disabled={!why.trim()} style={{ flex: 1 }} />}>
      <Field label="السبب" need value={why} onChange={setWhy} placeholder={from ? 'مثال: العميل طلب موظف تاني' : 'مثال: طلب من الموقع'} />
      <Gap h={8} /><Chips onPick={setWhy} at={why} items={(from ? ['طلب العميل', 'توزيع الشغل', 'الموظف في إجازة'] : ['طلب من الموقع', 'توزيع الشغل']).map((x) => [x, x] as const)} />
    </Sheet>
  );
}

// ---------------------------------------------------------------- tasks
export function TaskSheet({ open, onClose, who, assignee }: Open & { who?: Who | null; assignee?: Who | null }) {
  const { me } = useTeam();
  const { busy, run } = useRun();
  const { items } = useAssignable(open);
  const [f, set] = useState({ title: '', description: '', dueAt: moment(addDays(todayKey(), 1), '16:00').toISOString(), to: '' });
  const to = f.to || assignee?.id || me?.user.id || '';
  const save = async () => {
    const r = await run('task', '/api/v2/tasks', { body: { title: f.title.trim(), description: f.description.trim(), dueAt: f.dueAt || undefined, assignee: to, customer: who?.id, kind: who ? 'follow_up' : 'task' }, ok: to === me?.user.id ? 'اتضافت المهمة' : 'اتضافت المهمة ووصل تنبيه', touch: ['/api/v2/tasks', '/api/v2/my-day', '/api/v2/my-team', ...(who ? fileTouch(who.id) : [])] });
    if (r) { set({ ...f, title: '', description: '' }); onClose(); }
  };
  return (
    <Sheet open={open} onClose={onClose} t={who ? 'متابعة جديدة' : 'مهمة جديدة'} s={who?.name} foot={<Btn t="أضف" onPress={save} loading={busy === 'task'} disabled={!f.title.trim()} style={{ flex: 1 }} />}>
      <Fields>
        <Field label="المطلوب" need value={f.title} onChange={(title) => set({ ...f, title })} placeholder="اتصال، أو إرسال عرض سعر" />
        <When label="الموعد" none value={f.dueAt} onChange={(dueAt) => set({ ...f, dueAt })} />
        {items.length > 1 ? <Select label="مسندة إلى" title="المهمة لمين؟" search value={to} onChange={(x) => set({ ...f, to: x })} items={items.map((x) => ({ k: x.id, t: x.id === me?.user.id ? `${x.name} (أنا)` : x.name, s: roleName(x.role) }))} /> : null}
        <Field label="تفاصيل" hint="اختياري" lines={3} value={f.description} onChange={(description) => set({ ...f, description })} />
      </Fields>
    </Sheet>
  );
}
export function LaterSheet({ open, onClose, task }: Open & { task: Pick<Task, '_id' | '__v' | 'dueAt'> }) {
  const { busy, run } = useRun();
  const [at, set] = useState(moment(addDays(todayKey(), 1), '16:00').toISOString());
  const save = async () => { if (await run('later', `/api/v2/tasks/${task._id}`, { method: 'PUT', body: { __v: task.__v, dueAt: at }, ok: `اتأجلت لـ ${near(at, 'ar', true)} ${time(at)}`, touch: ['/api/v2/tasks', '/api/v2/my-day'] })) onClose(); };
  return <Sheet open={open} onClose={onClose} t="أجّلها لإمتى؟" foot={<Btn t="أجّل" onPress={save} loading={busy === 'later'} style={{ flex: 1 }} />}><When label="الموعد الجديد" value={at} onChange={(x) => set(x || at)} /></Sheet>;
}

// ---------------------------------------------------------------- a file that is with somebody else
export function AskSheet({ open, onClose, who, owner, done }: Open & { who: Who; owner?: string; done?: () => void }) {
  const { busy, run } = useRun();
  const [sec, setSec] = useState<string[]>(['contact']);
  const [why, setWhy] = useState('');
  const [days, setDays] = useState('3');
  const send = async () => { if (await run('ask', `/api/v2/customers/${who.id}/access-requests`, { body: { sections: sec, purpose: why.trim(), durationHours: Number(days) * 24 }, ok: owner ? `اتبعت الطلب لـ ${owner}` : 'اتبعت الطلب للإدارة', touch: ['/api/v2/access-requests'] })) { setWhy(''); onClose(); done?.(); } };
  return (
    <Sheet open={open} onClose={onClose} t="اطلب فتح الملف" s={`${who.name}${owner ? `، مع ${owner}` : ''}`} foot={<Btn t="ابعت الطلب" onPress={send} loading={busy === 'ask'} disabled={!sec.length || why.trim().length < 5} style={{ flex: 1 }} />}>
      <Fields>
        <View><Label t="محتاج تشوف إيه؟" /><Rw g={8} style={{ flexWrap: 'wrap' }}>{(['contact', 'financial', 'documents', 'notes'] as const).map((k) => <Chip key={k} t={SECTIONS[k]} on={sec.includes(k)} onPress={() => setSec(sec.includes(k) ? sec.filter((x) => x !== k) : [...sec, k])} />)}</Rw></View>
        <View><Label t="لمدة" /><Chips at={days} onPick={setDays} items={[['1', 'يوم'], ['3', '3 أيام'], ['7', 'أسبوع']]} /></View>
        <Field label="السبب" need value={why} onChange={setWhy} placeholder="مثال: العميل كلّمني على رقمي" />
      </Fields>
    </Sheet>
  );
}

// ---------------------------------------------------------------- a reason, a confirmation that needs words
export function WhySheet({ open, onClose, t, s, label = 'السبب', ph, yes, onYes, busy, bad = true, min = 1, children, quick }: Open & { t: string; s?: string; label?: string; ph?: string; yes: string; onYes: (why: string) => Promise<unknown> | void; busy?: boolean; bad?: boolean; min?: number; children?: ReactNode; quick?: string[] }) {
  const [why, set] = useState('');
  return (
    <Sheet open={open} onClose={onClose} t={t} s={s} foot={<Btn k={bad ? 'r' : 'p'} t={yes} loading={busy} disabled={why.trim().length < min} onPress={async () => { buzz(); if (await onYes(why.trim())) set(''); }} style={{ flex: 1 }} />}>
      {children}<Field label={label} lines={3} value={why} onChange={set} placeholder={ph} />
      {quick ? <><Gap h={10} /><Chips onPick={set} at={why} items={quick.map((x) => [x, x] as const)} /></> : null}
    </Sheet>
  );
}
export const Told = ({ t }: { t: string }) => <T size={14.5} lh={24} c="ink2">{t}</T>;
