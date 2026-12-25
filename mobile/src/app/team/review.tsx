// The month's review of one person: a mark from 1 to 5 for each point, and a word to them
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Btn, Empty, F1, Field, Gap, Page, Q, Rw, T, ask } from '@/kit';
import { num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { monthText, useRun } from '@/lib/team';
import { Ini } from '@/screens/team/parts';
import { Rate } from '@/screens/team/rate';
import { BOARD, type Board } from './reviews';

export default function ReviewPage() {
  const { user } = useLocalSearchParams<{ user: string }>();
  const board = useQuery<Board>(BOARD, { fresh: 20 });
  const who = board.data?.items.find((x) => x.user === user);
  const old = useQuery<{ item: any }>(who?.review ? `/api/v2/performance/${who.review._id}` : null, { fresh: 0 });
  const { busy, run } = useRun();
  const [marks, setMarks] = useState<Record<string, number>>({});
  const [words, setWords] = useState<{ strengths?: string; improve?: string }>({});
  const r = old.data?.item;
  const mark = (k: string) => marks[k] ?? (r?.scores || []).find((s: any) => s.key === k)?.score ?? 0;
  const crit = board.data?.criteria || [];
  const all = crit.length > 0 && crit.every((k) => mark(k.key) > 0);
  const locked = r?.status === 'acknowledged';
  const sent = r && r.status !== 'draft';
  const touch = ['/api/v2/performance', '/api/v2/my-team'];
  const save = async (send: boolean) => {
    if (send && !sent && !await ask({ t: 'تبعت التقييم؟', s: `هيوصل لـ${who?.name} تنبيه، ويشوف الدرجات والكلمة.`, yes: 'ابعت' })) return;
    let x = r;
    if (!x) { const made = await run<{ item: any }>('go', '/api/v2/performance', { body: { month: board.data?.month, user }, touch }); if (!made) return; x = made.item; }
    const kept = await run<{ item: any }>('go', `/api/v2/performance/${x._id}`, { method: 'PUT', body: { __v: x.__v, scores: Object.fromEntries(crit.map((k) => [k.key, mark(k.key)])), strengths: words.strengths ?? x.strengths, improve: words.improve ?? x.improve }, ok: send && !sent ? undefined : 'اتحفظ التقييم', touch });
    if (!kept) return;
    if (send && !sent && !await run('go', `/api/v2/performance/${x._id}/submit`, { body: { __v: kept.item.__v }, ok: 'اتبعت التقييم', touch })) return;
    router.back();
  };
  return (
    <Page t={board.data ? `تقييم ${monthText(board.data.month)}` : 'التقييم'} home="/team/reviews" foot={who && !locked ? sent ? <Btn t="احفظ التعديل" onPress={() => save(false)} loading={!!busy} disabled={!all} style={{ flex: 1 }} /> : <><Btn t="ابعت التقييم" onPress={() => save(true)} loading={!!busy} disabled={!all} style={{ flex: 1 }} /><Btn k="s" t="مسودة" onPress={() => save(false)} disabled={!!busy} style={{ width: 104 }} /></> : undefined}>
      <Q q={board}>{() => (!who ? <Empty icon="star" t="مش في قايمة التقييم" /> : (
        <>
          <Rw g={12} style={{ paddingTop: 4, paddingBottom: 6 }}><Ini n={who.name} s={52} /><F1><T f="b" size={17} lh={26}>{who.name}</T><T size={14} c="ink3">{locked ? 'اطّلع على التقييم، وما بيتعدّلش' : sent ? 'اتبعت، ولسه ينفع تعدّله' : [who.jobTitle, who.team].filter(Boolean).join(' · ')}</T></F1></Rw>
          {crit.map((k) => <Rate key={k.key} t={k.ar} n={mark(k.key)} onPick={locked ? undefined : (n) => setMarks({ ...marks, [k.key]: n })} />)}
          {all ? <T f="b" style={{ marginTop: 14 }}>المتوسط {num(Math.round((crit.reduce((n, k) => n + mark(k.key), 0) / crit.length) * 10) / 10)} من 5</T> : null}
          <Gap h={16} />
          <Field label="إيه اللي كان كويس؟" lines={3} value={words.strengths ?? r?.strengths ?? ''} onChange={(strengths) => setWords({ ...words, strengths })} placeholder="هتوصله مع التقييم" /><Gap h={14} />
          <Field label="إيه اللي يتحسّن؟" lines={3} value={words.improve ?? r?.improve ?? ''} onChange={(improve) => setWords({ ...words, improve })} />
        </>
      ))}</Q>
    </Page>
  );
}
