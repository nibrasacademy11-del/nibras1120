// The person's own monthly reviews
import { useState } from 'react';
import { Btn, Cl, Empty, Note, Page, Q, Row } from '@/kit';
import { num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { monthText, useRun } from '@/lib/team';
import { Bal, H } from '@/screens/team/parts';
import { Rate } from '@/screens/team/rate';

type Review = { _id: string; __v: number; month: string; status: string; average: number; scores: { key: string; ar: string; nameAr?: string; score: number }[]; strengths: string; improve: string; reviewerName: string };
export default function Performance() {
  const q = useQuery<{ items: Review[] }>('/api/v2/performance/mine', { fresh: 30 });
  const { busy, run } = useRun();
  const [at, setAt] = useState('');
  return (
    <Page t="تقييمي" home="/team/me" refresh={q}>
      <Q q={q}>{(d) => { const x = d.items.find((y) => y._id === at) || d.items[0]; return x ? (
        <>
          <Bal t={monthText(x.month, true)} of={`${num(x.average)} من 5`} />
          {x.scores.map((s) => <Rate key={s.key} t={s.ar || s.nameAr || ''} n={s.score} />)}
          <Cl g={12} style={{ marginTop: 20 }}>{x.strengths ? <Note icon="star">{x.reviewerName}: {x.strengths}</Note> : null}{x.improve ? <Note icon="target">يتحسّن: {x.improve}</Note> : null}</Cl>
          {x.status === 'submitted' ? <Btn t="اطّلعت على التقييم" icon="check" loading={busy === 'ack'} onPress={() => run('ack', `/api/v2/performance/${x._id}/acknowledge`, { body: { __v: x.__v }, ok: 'اتسجّل إنك اطّلعت عليه', touch: ['/api/v2/performance'] })} style={{ marginTop: 16 }} /> : null}
          {d.items.length > 1 ? <><H t="الشهور اللي قبله" />{d.items.filter((y) => y !== x).map((y) => <Row key={y._id} icon="star" t={monthText(y.month, true)} s={`${num(y.average)} من 5`} onPress={() => setAt(y._id)} />)}</> : null}
        </>
      ) : <Empty icon="star" t="لسه مفيش تقييمات" s="أول ما قائد فريقك يبعت تقييم الشهر هيوصلك تنبيه." />; }}</Q>
    </Page>
  );
}
