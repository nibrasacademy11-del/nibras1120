// One complaint: what the customer wrote, what was answered, and the answer now
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Check, Cl, Empty, Field, Fields, Gap, Page, Q, Row, Seg, T, Tag } from '@/kit';
import { ltr } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { ABOUT, COMPLAINT, openFileOf, useRun, useTeam, when } from '@/lib/team';
import { COMPLAINTS, type Complaint } from '@/screens/team/desk';
import { Log, Reach } from '@/screens/team/parts';
import { PersonSheet } from '@/screens/team/sheets';

export default function ComplaintPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { can } = useTeam();
  const q = useQuery<{ items: Complaint[] }>(COMPLAINTS);
  const { busy, run } = useRun();
  const x = q.data?.items.find((y) => y._id === id);
  const [f, set] = useState({ note: '', to: '', internal: false });
  const [who, setWho] = useState(false);
  const touch = ['/api/v2/complaints', '/api/v2/my-day', ...(x?.customer ? [`/api/v2/customers/${x.customer._id}`] : [])];
  const status = f.to || (x?.status === 'open' ? 'in_progress' : x?.status || '');
  const solved = ['resolved', 'closed'].includes(status);
  const may = can('complaints.update');
  const send = async () => {
    const r = await run('send', `/api/v2/complaints/${id}`, { method: 'PUT', body: { __v: x?.__v, note: f.note.trim(), status, internal: !solved && f.internal, ...(solved ? { resolution: f.note.trim() || x?.resolution } : {}) }, ok: f.internal && !solved ? 'اتحفظت الملاحظة' : solved ? 'اتقفلت الشكوى ووصل العميل الرد' : 'اتبعت الرد للعميل', touch });
    if (r) { set({ note: '', to: '', internal: false }); if (solved) router.back(); }
  };
  return (
    <Page t={x ? ltr(x.complaintNo) : 'الشكوى'} home="/team/complaints" refresh={q} right={x ? <View style={{ marginEnd: 10 }}><Tag t={(COMPLAINT[x.status] || COMPLAINT.open)[0]} k={(COMPLAINT[x.status] || COMPLAINT.open)[1]} /></View> : null}
      foot={x && may ? <Btn t={f.internal && !solved ? 'احفظ الملاحظة' : 'ابعت الرد'} onPress={send} loading={busy === 'send'} disabled={!f.note.trim() && status === x.status} style={{ flex: 1 }} /> : undefined}>
      <Q q={q}>{() => (!x ? <Empty icon="message-circle-warning" t="الشكوى مش موجودة" /> : (
        <>
          <T v="h1" size={21}>{x.subject}</T>
          <T c="ink2" style={{ marginTop: 3, marginBottom: 14 }}>{[x.customer?.nameAr, ABOUT[x.category], when(x.createdAt)].filter(Boolean).join(' · ')}</T>
          <Log items={[{ key: 'first', icon: 'message-circle-warning', t: x.description, s: `العميل · ${when(x.createdAt)}` }, ...(x.updates || []).filter((u) => u.note && u.note !== 'Created').map((u, i) => ({ key: String(i), icon: u.internal ? 'lock' as const : 'reply' as const, t: u.note, s: `${u.byName}${u.internal ? ' · ملاحظة للفريق بس' : ''} · ${when(u.at)}` })), ...(x.resolution && ['resolved', 'closed'].includes(x.status) ? [{ key: 'end', icon: 'circle-check' as const, t: x.resolution, s: 'طريقة الحل' }] : [])]} />
          {x.customer ? <Cl><Row icon="user-round" t={x.customer.nameAr} s="ملف العميل" onPress={() => openFileOf(x.customer._id)} end={<Reach phone={x.customer.contact?.phone} bg={false} />} arrow={false} /></Cl> : null}
          <Row icon="users-round" t={x.assignee?.name || 'لسه محدش مسؤول'} s="المسؤول" onPress={may ? () => setWho(true) : undefined} arrow={false} end={may ? <Tag t="تغيير" /> : null} />
          {may ? (
            <><Gap h={14} /><Fields>
              <Seg at={status} onPick={(to) => set({ ...f, to })} items={[{ k: 'in_progress', t: 'بنتابعها' }, { k: 'resolved', t: 'اتحلت' }]} />
              <Field label={solved ? 'اتحلت إزاي؟' : f.internal ? 'ملاحظة للفريق' : 'رد للعميل'} need={solved && !x.resolution} lines={4} value={f.note} onChange={(note) => set({ ...f, note })} placeholder={f.internal && !solved ? 'العميل مش هيشوفها' : 'العميل هيشوفه في حسابه'} />
              {solved ? null : <Check on={f.internal} onPress={() => set({ ...f, internal: !f.internal })} label="ملاحظة للفريق بس"><T>ملاحظة للفريق بس، العميل ما يشوفهاش</T></Check>}
            </Fields></>
          ) : null}
        </>
      ))}</Q>
      <PersonSheet open={who} onClose={() => setWho(false)} t="مين هيتابع الشكوى؟" skip={x?.assignee?._id} busy={busy} onPick={async (p) => { if (await run(p.id, `/api/v2/complaints/${id}`, { method: 'PUT', body: { __v: x?.__v, assignee: p.id }, ok: `الشكوى بقت مع ${p.name}`, touch })) setWho(false); }} />
    </Page>
  );
}
