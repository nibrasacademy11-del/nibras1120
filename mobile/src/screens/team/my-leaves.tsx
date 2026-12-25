// The person's own days off: ask for one, and see what happened to the others
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, DateField, Empty, Field, Fields, Gap, Ib, Label, Q, Row, Rw, Seg, Tag, ask } from '@/kit';
import { todayKey } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { DECIDED, nameOf, useRun, useTeam } from '@/lib/team';
import { leaveText } from './approvals';
import { H } from './parts';
import { Chips } from './sheets';

const MINE = '/api/v2/leaves?box=mine';
export function MyLeaves() {
  const { can } = useTeam();
  const q = useQuery<{ items: any[] }>(MINE, { fresh: 20 });
  const { busy, run } = useRun();
  const day = todayKey();
  const [f, set] = useState({ off: true, type: 'annual', from: day, to: day, hours: '2', reason: '' });
  const send = async () => {
    const r = await run('send', '/api/v2/leaves', { body: { type: f.off ? f.type : 'permission', from: f.from, to: f.off ? f.to : f.from, hours: f.off ? 0 : Number(f.hours), reason: f.reason.trim() }, ok: 'اتبعت الطلب، وهيوصلك الرد', touch: ['/api/v2/leaves'] });
    if (r) set({ ...f, reason: '' });
  };
  const drop = async (x: any) => { if (await ask({ t: 'تلغي الطلب؟', s: leaveText(x), yes: 'الغِ الطلب', bad: true })) run(x._id, `/api/v2/leaves/${x._id}/cancel`, { body: { __v: x.__v }, ok: 'اتلغى الطلب', touch: ['/api/v2/leaves'] }); };
  return (
    <>
      {can('leaves.create') ? (
        <>
          <Seg at={f.off ? 'off' : 'hours'} onPick={(k) => set({ ...f, off: k === 'off' })} items={[{ k: 'off', t: 'إجازة' }, { k: 'hours', t: 'استئذان' }]} /><Gap h={18} />
          <Fields>
            {f.off ? <Chips at={f.type} onPick={(type) => set({ ...f, type })} items={[['annual', 'سنوية'], ['sick', 'مرضية'], ['unpaid', 'بدون أجر'], ['other', 'أخرى']]} /> : null}
            {f.off ? <Rw g={12}><View style={{ flex: 1 }}><DateField short label="من" value={f.from} onChange={(from) => set({ ...f, from, to: f.to < from ? from : f.to })} /></View><View style={{ flex: 1 }}><DateField short label="إلى" value={f.to} min={f.from} onChange={(to) => set({ ...f, to })} /></View></Rw>
              : <><DateField label="اليوم" value={f.from} onChange={(from) => set({ ...f, from })} /><View><Label t="كام ساعة؟" /><Chips at={f.hours} onPick={(hours) => set({ ...f, hours })} items={[['1', 'ساعة'], ['2', 'ساعتين'], ['3', '3 ساعات'], ['4', '4 ساعات']]} /></View></>}
            <Field label="السبب" lines={2} value={f.reason} onChange={(reason) => set({ ...f, reason })} />
            <Btn t="ابعت الطلب" onPress={send} loading={busy === 'send'} />
          </Fields>
        </>
      ) : null}
      <H t="طلباتي" />
      <Q q={q}>{(d) => (d.items.length ? d.items.map((x) => { const [t, k] = DECIDED[x.status] || ['', '']; return <Row key={x._id} icon="calendar-days" k={x.status === 'approved' ? 'ok' : x.status === 'rejected' ? 'bad' : x.status === 'pending' ? 'go' : ''} t={leaveText(x)} lines={2} s={x.decidedBy ? [nameOf(x.decidedBy), x.decisionNote].filter(Boolean).join(': ') : x.reason || undefined} arrow={false} end={x.status === 'pending' ? <Ib n="x" s={20} label="إلغاء الطلب" onPress={() => drop(x)} /> : <Tag t={t} k={k} />} />; }) : <Empty t="لسه ما طلبتش إجازات" top={10} />)}</Q>
    </>
  );
}
