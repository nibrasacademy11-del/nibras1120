// What waits for a decision: money, days off, files to open, data to correct
import { useState } from 'react';
import { View } from 'react-native';
import { Empty, Loading, Row, T, type IconName, type SqKind } from '@/kit';
import { count, date, ltr, money, num } from '@/lib/format';
import { APPROVAL, LEAVES as KINDS, METHODS, SECTIONS, go, idOf, nameOf, openFileOf, useRun, when } from '@/lib/team';
import { FIELD_NAMES } from '@/lib/timeline';
import { Diff, JobBtn, JobCard } from './parts';
import { WhySheet } from './sheets';
import type { useWaiting } from './waiting';

type W = ReturnType<typeof useWaiting>;
export type WaitRow = { key: string; icon: IconName; k: SqKind; t: string; s: string; to: string; at: string };
export function waitingRows(w: W): WaitRow[] {
  return [
    ...(w.receipts.data?.items || []).map((x): WaitRow => ({ key: x.id, icon: 'receipt-text', k: 'ok', t: `إيصال تحويل${x.amount ? ` ${x.amount}` : ''}`, s: [nameOf(x.customer) || x.name, when(x.at)].join(' · '), to: `/team/receipt/${x.id}`, at: x.at })),
    ...(w.pending.data?.items || []).map((x): WaitRow => ({ key: x._id, icon: 'credit-card', k: 'ok', t: `دفعة ${METHODS[x.method] || ''} ${money(x.amount, x.currency)}`, s: [nameOf(x.customer), nameOf(x.account)].filter(Boolean).join(' · '), to: `/team/payment/${x._id}`, at: x.createdAt })),
    ...(w.approvals.data?.items || []).map((x): WaitRow => ({ key: x._id, icon: APPROVAL[x.type]?.[1] || 'tag', k: APPROVAL[x.type]?.[2] || 'go', t: `${APPROVAL[x.type]?.[0] || 'طلب'}${x.amount ? ` ${money(x.amount, x.currency)}` : ''}`, s: [nameOf(x.customer), x.requestedBy ? `طلب من ${nameOf(x.requestedBy)}` : ''].filter(Boolean).join(' · '), to: `/team/approval/${x._id}`, at: x.createdAt })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1));
}
export const Money = ({ w }: { w: W }) => {
  const l = waitingRows(w);
  if (!w.receipts.data && !w.receipts.error && !w.approvals.data) return <Loading h={180} />;
  return l.length ? <View>{l.map((r) => <Row key={r.key} icon={r.icon} k={r.k} t={r.t} s={r.s} onPress={() => go(r.to)} />)}</View> : <Empty icon="circle-check" t="مفيش فلوس مستنية موافقة" top={30} />;
};

export function LeaveCards({ items }: { items: any[] }) {
  const { busy, run } = useRun();
  const [no, setNo] = useState<any>(null);
  const send = (x: any, decision: string, note = '') => run(x._id + decision, `/api/v2/leaves/${x._id}/decide`, { body: { __v: x.__v, decision, note }, ok: decision === 'approve' ? 'اتوافق على الإجازة ووصله تنبيه' : 'اترفض الطلب ووصله السبب', touch: ['/api/v2/leaves', '/api/v2/attendance'] });
  if (!items.length) return <Empty icon="calendar-check" t="مفيش طلبات إجازة مستنية" top={30} />;
  return (
    <View style={{ gap: 14 }}>
      {items.map((x) => (
        <JobCard key={x._id} n={nameOf(x.user)} k="go" s={leaveText(x)} line={x.reason || undefined}>
          <JobBtn k="p" icon="check" t="وافق" onPress={() => send(x, 'approve')} loading={busy === `${x._id}approve`} /><JobBtn t="ارفض" onPress={() => setNo(x)} />
        </JobCard>
      ))}
      <WhySheet open={!!no} onClose={() => setNo(null)} t="ارفض الإجازة" s={nameOf(no?.user)} yes="ارفض" busy={!!busy} onYes={async (why) => { const r = await send(no, 'reject', why); if (r) setNo(null); return r; }} />
    </View>
  );
}
export function leaveText(x: any) {
  const t = KINDS[x.type] || KINDS.other;
  if (x.type === 'permission') return `${t} · ${date(x.from)}${x.hours ? ` · ${count(x.hours, ['ساعة', 'ساعتين', 'ساعات', 'ساعة'])}` : ''}`;
  return x.from === x.to ? `${t} · ${date(x.from)}` : `${t} · من ${date(x.from, 'ar', { year: false })} لـ ${date(x.to)}`;
}

export function AccessCards({ items }: { items: any[] }) {
  const { busy, run } = useRun();
  const [no, setNo] = useState<any>(null);
  const send = (x: any, decision: string, note = '') => run(idOf(x) + decision, `/api/v2/access-requests/${idOf(x)}/decide`, { body: { __v: x.__v, decision, note }, ok: decision === 'approve' ? 'اتفتح الملف ووصله تنبيه' : 'اترفض الطلب ووصله السبب', touch: ['/api/v2/access-requests'] });
  if (!items.length) return <Empty icon="lock" t="مفيش طلبات تصريح مستنية" top={30} />;
  return (
    <View style={{ gap: 14 }}>
      {items.map((x) => (
        <JobCard key={idOf(x)} n={nameOf(x.requester)} k="go" s={`طلب يفتح ملف ${nameOf(x.customer)}`} onPress={x.customer ? () => openFileOf(idOf(x.customer)) : undefined}
          line={<View style={{ gap: 2 }}><T f="s" lh={25}>{(x.sections || []).map((k: string) => SECTIONS[k] || k).join('، ')} · لمدة {count(Math.max(1, Math.round((x.durationHours || 24) / 24)), ['يوم', 'يومين', 'أيام', 'يوم'])}</T>{x.purpose ? <T size={14.5} c="ink2">السبب: {x.purpose}</T> : null}</View>}>
          <JobBtn k="p" icon="check" t="وافق" onPress={() => send(x, 'approve')} loading={busy === `${idOf(x)}approve`} /><JobBtn t="ارفض" onPress={() => setNo(x)} />
        </JobCard>
      ))}
      <WhySheet open={!!no} onClose={() => setNo(null)} t="ارفض الطلب" s={nameOf(no?.requester)} yes="ارفض" busy={!!busy} onYes={async (why) => { const r = await send(no, 'reject', why); if (r) setNo(null); return r; }} />
    </View>
  );
}
export function DataCards({ items }: { items: any[] }) {
  const { busy, run } = useRun();
  const [no, setNo] = useState<any>(null);
  const send = (x: any, decision: string, note = '') => run(x._id + decision, `/api/v2/profile-requests/${x._id}/decide`, { body: { __v: x.__v, decision, note }, ok: decision === 'approve' ? 'اتعدلت البيانات ووصل العميل رد' : 'اترفض الطلب ووصل العميل السبب', touch: ['/api/v2/profile-requests', '/api/v2/customers', '/api/v2/my-day'] });
  if (!items.length) return <Empty icon="user-round-check" t="مفيش طلبات تعديل بيانات" top={30} />;
  return (
    <View style={{ gap: 14 }}>
      {items.map((x) => (
        <JobCard key={x._id} n={nameOf(x.customer)} k="ok" s={`طلب تعديل بياناته · ${when(x.createdAt)}`} onPress={x.customer ? () => openFileOf(idOf(x.customer)) : undefined}
          line={<View>{x.changes.map((c: any) => <Diff key={c.field} label={FIELD_NAMES[c.field] || c.field} a={say(c.from)} b={say(c.to)} />)}{x.reason ? <T size={14.5} c="ink2" style={{ marginTop: 10 }}>السبب: {x.reason}</T> : null}{x.changes.some((c: any) => NAMES.includes(c.field)) ? <T size={14.5} c="ink2" style={{ marginTop: 6 }}>الشهادات السارية هتتعاد بالاسم الجديد.</T> : null}</View>}>
          <JobBtn k="p" icon="check" t="وافق" onPress={() => send(x, 'approve')} loading={busy === `${x._id}approve`} /><JobBtn t="ارفض" onPress={() => setNo(x)} />
        </JobCard>
      ))}
      <WhySheet open={!!no} onClose={() => setNo(null)} t="ارفض التعديل" s="السبب بيوصل للعميل." yes="ارفض" busy={!!busy} onYes={async (why) => { const r = await send(no, 'reject', why); if (r) setNo(null); return r; }} />
    </View>
  );
}
const say = (v: any) => (v === null || v === undefined ? '' : typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? date(v) : typeof v === 'number' ? num(v) : /^[\d+ ]+$/.test(String(v)) ? ltr(String(v)) : String(v));
const NAMES = ['nameAr', 'nameEn', 'name'];
