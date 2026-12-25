// One programme of one customer: its modules, each with what this person may do next
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Cl, Empty, Fail, Find, Loading, Note, Page, Q, Row, Rw, Sheet, Sq, T, Tag, F1 } from '@/kit';
import { date, ltr, norm, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { ACTIONS, ENROLLED, MODULE, fileTouch, nameOf, openFileOf, useRun, useTeam } from '@/lib/team';
import { DONE } from '@/screens/team/file-programs';
import { H, JobBtn, JobCard } from '@/screens/team/parts';
import { WhySheet } from '@/screens/team/sheets';
import type { Prog } from '../enroll/[id]';

export const NEEDS = ['team_leader_reject', 'reject', 'reopen'];
export default function EnrollmentPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { can } = useTeam();
  const q = useQuery<{ item: any }>(`/api/v2/enrollments/${id}`);
  const { busy, run } = useRun();
  const [why, setWhy] = useState<{ m: any; a: string } | null>(null);
  const [swap, setSwap] = useState(false);
  const e = q.data?.item;
  const act = (m: any, a: string, note = '') => run(m.module + a, `/api/v2/enrollments/${id}/modules/${m.module}`, { body: { __v: e.__v, action: a, note }, ok: ACTIONS[a]?.[1] || 'اتحفظ', touch: [`/api/v2/enrollments/${id}`, '/api/v2/reviews', '/api/v2/certificates', ...fileTouch(e.customer._id)] });
  return (
    <Page t="تسجيل المتدرب" home="/team/customers" refresh={q}>
      <Q q={q}>{() => { const [w, k] = ENROLLED[e.status] || ['', ''], done = e.modules.filter((m: any) => DONE.includes(m.status)).length; return (
        <>
          <T v="h1" size={22}>{e.programTitleAr}</T>
          <Rw g={8} style={{ marginTop: 6, flexWrap: 'wrap' }}><Tag t={w} k={k} /><T size={14} c="ink3">{ltr(e.enrollmentNo)} · {date(e.enrolledAt)}</T></Rw>
          {e.modules.length ? <Rw g={12} style={{ marginTop: 16 }}><F1><Sq n={e.modules.length} done={done} big max={30} /></F1><T f="d">{num(done)} من {num(e.modules.length)}</T></Rw> : null}
          <View style={{ height: 8 }} />
          <Row icon="user-round" t={nameOf(e.customer)} s={ltr(e.customer?.customerNo || '')} onPress={() => openFileOf(e.customer._id)} />
          <Row icon="calendar-days" t={nameOf(e.cohort) || (e.waitingSince ? 'قايمة الانتظار' : 'من غير مجموعة')} s="المجموعة" arrow={false} />
          {e.permissions?.canChangeProgram ? <Row icon="pencil-ruler" t="غيّر البرنامج" s="لو اتسجّل تخصص غلط. المبلغ بيفضل زي ما هو" slines={2} onPress={() => setSwap(true)} /> : null}
          <H t="المحاور" />
          <Cl g={12} style={{ marginTop: 8 }}>
            {e.modules.map((m: any) => { const [t, kk] = MODULE[m.status] || ['', '']; const acts: string[] = (m.actions || []).filter((a: string) => ACTIONS[a]); return (
              <JobCard key={m.module} n={m.titleAr} tag={t} k={kk} line={m.rejectionReason && m.status === 'rejected' ? `سبب الرفض: ${m.rejectionReason}` : undefined}>
                {acts.length ? <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{acts.map((a, i) => <View key={a} style={{ flexGrow: 1, flexBasis: '46%', flexDirection: 'row' }}><JobBtn k={i || a.includes('reject') ? 's' : 'p'} t={ACTIONS[a][0]} loading={busy === m.module + a} onPress={() => (NEEDS.includes(a) ? setWhy({ m, a }) : act(m, a))} /></View>)}</View> : null}
              </JobCard>
            ); })}
          </Cl>
          {!e.modules.length ? <Note icon="info">البرنامج ده لسه مالوش محاور.</Note> : null}
        </>
      ); }}</Q>
      <WhySheet open={!!why} onClose={() => setWhy(null)} t={why ? ACTIONS[why.a][0] : ''} s={why?.m.titleAr} yes="حفظ" busy={!!busy} onYes={async (note) => { const r = why ? await act(why.m, why.a, note) : null; if (r) setWhy(null); return r; }} />
      {swap && e && can('programs.view') ? <Swap e={e} onClose={() => setSwap(false)} /> : null}
    </Page>
  );
}
function Swap({ e, onClose }: { e: any; onClose: () => void }) {
  const q = useQuery<{ items: Prog[] }>('/api/v2/programs?limit=300', { fresh: 600 });
  const { busy, run } = useRun();
  const [s, setS] = useState('');
  const [to, setTo] = useState<Prog | null>(null);
  if (to) return <WhySheet open onClose={onClose} t={to.titleAr} s="البرنامج هيتغيّر، والمستحقات والدفعات تفضل زي ما هي." yes="غيّر البرنامج" bad={false} busy={!!busy} quick={['اتسجّل غلط', 'العميل غيّر رأيه']} onYes={async (reason) => { const r = await run('swap', `/api/v2/enrollments/${e._id}/program`, { body: { __v: e.__v, program: to._id, reason }, ok: 'اتغيّر البرنامج', touch: [`/api/v2/enrollments/${e._id}`, ...fileTouch(e.customer._id)] }); if (r) onClose(); return r; }} />;
  const l = (q.data?.items || []).filter((x) => x._id !== String(e.program?._id || e.program) && norm(x.titleAr).includes(norm(s)));
  return (
    <Sheet open onClose={onClose} t="البرنامج الصحيح" full>
      <Find value={s} onChange={setS} placeholder="ابحث باسم البرنامج" />
      {!q.data ? q.error ? <Fail e={q.error} /> : <Loading /> : l.length ? l.map((x) => <Row key={x._id} icon="graduation-cap" t={x.titleAr} lines={2} onPress={() => setTo(x)} />) : <Empty t="مفيش برنامج بالاسم ده" />}
    </Sheet>
  );
}
