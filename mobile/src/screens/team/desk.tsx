// What customers asked for: orders and messages from the website, complaints, certificates to issue
import { useState } from 'react';
import { View } from 'react-native';
import { Cl, Empty, Q, Row, Seg, T, Tag, toast, type SqKind } from '@/kit';
import { ltr, money, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { COMPLAINT, go, openFileOf, sums, useRun, useTeam, when, type Sum } from '@/lib/team';
import { JobBtn, JobCard, Reach } from './parts';
import { MoveSheet } from './sheets';

type Order = { id: string; kind: 'order' | 'application' | 'message'; at: string; status: string; name: string; phone: string; email: string; country: string; program: string; subject: string; message: string; items: { title: string }[]; totals: Sum[]; customer: { id: string; customerNo: string; name: string; status: string; owner: { id: string; name: string } | null } | null };
const KIND = { order: ['طلب شراء', 'br'], application: ['استمارة', 'br'], message: ['رسالة', 'go'] } as const;
const STATE: Record<string, string> = { New: 'جديد', 'In Progress': 'بنتابعه', Replied: 'اترد عليه', Closed: 'مقفول' };
export const ORDERS = '/api/v2/web-orders?limit=60';
export function WebOrders() {
  const { can } = useTeam();
  const [all, setAll] = useState('open');
  const q = useQuery<{ items: Order[]; total: number; waiting: number }>(`${ORDERS}${all === 'all' ? '&state=all' : ''}`, { fresh: 20 });
  const { busy, run } = useRun();
  const [give, setGive] = useState<Order | null>(null);
  const done = (x: Order, status: string, ok: string) => run(x.id, `/api/v2/web-orders/${x.id}`, { method: 'PUT', body: { status }, ok, touch: ['/api/v2/web-orders', '/api/v2/my-day'] });
  const may = can('customers.assign') || can('customers.manage', 'team');
  return (
    <Cl g={14}>
      <Seg at={all} onPick={setAll} items={[{ k: 'open', t: 'المستنية' }, { k: 'all', t: 'الكل' }]} />
      <Q q={q}>{(d) => (d.items.length ? (
        <Cl g={14}>
          {d.items.map((x) => { const [w, k] = KIND[x.kind] || KIND.message; const open = ['New', 'In Progress'].includes(x.status); const what = x.items?.length ? x.items.map((i) => i.title).filter(Boolean).join('، ') : x.program; return (
            <JobCard key={x.id} n={x.customer?.name || x.name} s={`${when(x.at)}${x.customer?.owner ? ` · مع ${x.customer.owner.name}` : ''}`} tag={open ? w : STATE[x.status]} k={open ? k : ''} onPress={x.customer ? () => openFileOf(x.customer?.id || '') : undefined}
              line={<View style={{ gap: 3 }}>{what ? <T f="s" lh={25}>{what}{x.totals?.length ? ` · ${sums(x.totals)}` : ''}</T> : null}{x.kind === 'message' && (x.subject || x.message) ? <T f={what ? 'r' : 's'} lh={24.5} lines={5}>{[x.subject, x.message].filter(Boolean).join(': ')}</T> : null}{x.country ? <T size={14} c="ink3">{x.country}</T> : null}</View>}>
              {open && x.customer && !x.customer.owner && may ? <JobBtn k="p" icon="users-round" t="وزّعه على موظف" onPress={() => setGive(x)} />
                : open ? <JobBtn icon="check" t="اترد عليه" loading={busy === x.id} onPress={() => done(x, 'Replied', 'اتسجّل إنه اترد عليه')} />
                : <JobBtn t="افتحه تاني" loading={busy === x.id} onPress={() => done(x, 'In Progress', 'رجع للمتابعة')} />}
              <Reach phone={x.phone} />
            </JobCard>
          ); })}
          {d.total > d.items.length ? <T size={14} c="ink3" center>أحدث {num(d.items.length)} من {num(d.total)}</T> : null}
        </Cl>
      ) : <Empty icon="globe" t="مفيش طلبات مستنية" s="طلبات الموقع والاستمارات والرسائل بتظهر هنا أول ما توصل." top={24} />)}</Q>
      {give?.customer ? <MoveSheet open onClose={() => setGive(null)} who={{ id: give.customer.id, name: give.customer.name }} done={() => done(give, 'In Progress', 'اتوزّع الطلب')} /> : null}
    </Cl>
  );
}

export type Complaint = { _id: string; __v: number; complaintNo: string; customer: any; subject: string; description: string; category: string; priority: string; status: string; assignee: { _id: string; name: string } | null; resolution: string; updates: { at: string; byName: string; status: string; note: string; internal: boolean }[]; createdAt: string };
export const COMPLAINTS = '/api/v2/complaints?limit=100';
export function Complaints() {
  const [at, setAt] = useState('open');
  const q = useQuery<{ items: Complaint[] }>(COMPLAINTS, { fresh: 20 });
  const openOnes = (l: Complaint[]) => l.filter((x) => ['open', 'in_progress'].includes(x.status));
  return (
    <Cl g={10}>
      <Seg at={at} onPick={setAt} items={[{ k: 'open', t: 'المفتوحة' }, { k: 'all', t: 'الكل' }]} />
      <Q q={q}>{(d) => { const l = at === 'open' ? openOnes(d.items) : d.items; return l.length ? <View>{l.map((x) => { const [w, k] = COMPLAINT[x.status] || COMPLAINT.open; return <Row key={x._id} icon="message-circle-warning" k={k as SqKind} t={x.subject} lines={2} s={[x.customer?.nameAr, ltr(x.complaintNo)].filter(Boolean).join(' · ')} end={<Tag t={w} k={k} />} arrow={false} onPress={() => go(`/team/complaint/${x._id}`)} />; })}</View> : <Empty icon="circle-check" t={at === 'open' ? 'مفيش شكاوى مفتوحة' : 'مفيش شكاوى'} top={24} />; }}</Q>
    </Cl>
  );
}

type Ready = { kind: string; enrollment: string; enrollmentNo: string; module: string | null; title: string; program: string; customer: { _id: string; customerNo: string; nameAr: string }; unpaid: { currency: string; remaining: number }[] | null; noCharge: boolean };
export const ELIGIBLE = '/api/v2/certificates/eligible';
export function CertsReady() {
  const { can } = useTeam();
  const q = useQuery<{ items: Ready[] }>(ELIGIBLE, { fresh: 30 });
  const { busy, run } = useRun();
  const issue = async (x: Ready) => {
    const r = await run<{ emailError?: string }>(x.enrollment + x.module, '/api/v2/certificates/issue', { body: { enrollment: x.enrollment, module: x.module || undefined, email: true }, touch: ['/api/v2/certificates', `/api/v2/customers/${x.customer._id}`, '/api/v2/my-day'] });
    if (r) toast(r.emailError ? 'صدرت الشهادة وظهرت في حساب العميل، بس الإيميل ما اتبعتش' : 'صدرت الشهادة ووصلت للعميل');
  };
  return (
    <Cl g={14}>
      <Q q={q}>{(d) => (d.items.length ? <Cl g={14}>{d.items.map((x) => { const owes = !!x.unpaid?.length || x.noCharge; return (
        <JobCard key={x.enrollment + x.module} n={x.customer.nameAr} k={owes ? 'bad' : 'ok'} s={ltr(x.customer.customerNo)} onPress={() => openFileOf(x.customer._id, owes ? 'financial' : 'enrollments')}
          line={<View><T f="s" lh={25}>{x.kind === 'module' ? `محور ${x.title}` : x.title}</T><T size={14} c={owes ? 'bad' : 'ink2'}>{x.unpaid?.length ? `متبقي ${x.unpaid.map((y) => money(y.remaining, y.currency)).join(' + ')}` : x.noCharge ? 'مفيش رسوم متسجلة على البرنامج' : 'مسدّد بالكامل'}</T></View>}>
          {owes ? <JobBtn icon="lock" t="مستنية السداد" onPress={() => toast('الشهادة بتصدر بعد السداد الكامل')} /> : <JobBtn k="p" icon="award" t="أصدر الشهادة" loading={busy === x.enrollment + x.module} onPress={() => issue(x)} />}
        </JobCard>
      ); })}</Cl> : <Empty icon="award" t="مفيش شهادات مستنية" s="أول ما محور يتعتمد، شهادته بتظهر هنا." top={24} />)}</Q>
      {can('documents.create', 'all') ? <Row icon="file-text" t="إفادة مالية أو عرض سعر" s="للعميل بصيغة PDF" onPress={() => go('/team/quote')} /> : null}
      {can('certificates.view') ? <Row icon="list" t="الشهادات اللي صدرت" onPress={() => go('/team/issued')} /> : null}
    </Cl>
  );
}
