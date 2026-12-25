// The modules that wait for a decision
import { useState } from 'react';
import { Cl, Empty, Page, Q } from '@/kit';
import { ltr } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { ACTIONS, go, nameOf, useRun, when } from '@/lib/team';
import { JobBtn, JobCard } from '@/screens/team/parts';
import { WhySheet } from '@/screens/team/sheets';
import { NEEDS } from './enrollment/[id]';

type Review = { enrollmentId: string; enrollmentNo: string; __v: number; customer: any; owner: any; program: string; module: { id: string; titleAr: string; submittedAt: string }; actions: string[] };
export default function Modules() {
  const q = useQuery<{ items: Review[] }>('/api/v2/reviews', { fresh: 20 });
  const { busy, run } = useRun();
  const [why, setWhy] = useState<{ x: Review; a: string } | null>(null);
  const act = (x: Review, a: string, note = '') => run(x.enrollmentId + x.module.id + a, `/api/v2/enrollments/${x.enrollmentId}/modules/${x.module.id}`, { body: { __v: x.__v, action: a, note }, ok: ACTIONS[a]?.[1], touch: ['/api/v2/reviews', '/api/v2/enrollments', '/api/v2/certificates', `/api/v2/customers/${x.customer?._id}`] });
  return (
    <Page t="مراجعة المحاور" home="/team/today" refresh={q}>
      <Q q={q}>{(d) => (d.items.length ? <Cl g={14}>{d.items.map((x) => (
        <JobCard key={x.enrollmentId + x.module.id} n={nameOf(x.customer)} k="br" s={[ltr(x.enrollmentNo), nameOf(x.owner), x.module.submittedAt ? when(x.module.submittedAt) : ''].filter(Boolean).join(' · ')} line={`محور ${x.module.titleAr}، ${x.program}`} onPress={() => go(`/team/enrollment/${x.enrollmentId}`)}>
          {x.actions.filter((a) => ACTIONS[a]).map((a) => <JobBtn key={a} k={a.includes('approve') ? 'p' : 's'} t={ACTIONS[a][0]} loading={busy === x.enrollmentId + x.module.id + a} onPress={() => (NEEDS.includes(a) ? setWhy({ x, a }) : act(x, a))} />)}
        </JobCard>
      ))}</Cl> : <Empty icon="clipboard-check" t="مفيش محاور مستنية مراجعة" />)}</Q>
      <WhySheet open={!!why} onClose={() => setWhy(null)} t={why ? ACTIONS[why.a][0] : ''} s={why?.x.module.titleAr} yes="حفظ" busy={!!busy} onYes={async (note) => { const r = why ? await act(why.x, why.a, note) : null; if (r) setWhy(null); return r; }} />
    </Page>
  );
}
