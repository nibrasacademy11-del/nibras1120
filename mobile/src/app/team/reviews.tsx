import { Empty, Page, Q, Row, Tag } from '@/kit';
import { num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { go, monthText } from '@/lib/team';
import { Ini } from '@/screens/team/parts';

export type Board = { month: string; criteria: { key: string; ar: string }[]; items: { user: string; name: string; jobTitle: string; team: string; review: { _id: string; status: string; average: number } | null }[] };
export const BOARD = '/api/v2/performance/board';
export default function Reviews() {
  const q = useQuery<Board>(BOARD, { fresh: 20 });
  return (
    <Page t={q.data ? `تقييم ${monthText(q.data.month)}` : 'التقييم الشهري'} home="/team/people" refresh={q}>
      <Q q={q}>{(d) => (d.items.length ? d.items.map((x) => <Row key={x.user} lead={<Ini n={x.name} k={x.review && x.review.status !== 'draft' ? 'ok' : ''} />} t={x.name} s={[x.jobTitle, x.team].filter(Boolean).join(' · ')} end={x.review ? <Tag k={x.review.status === 'draft' ? 'go' : 'ok'} t={x.review.status === 'draft' ? 'مسودة' : `${num(x.review.average)} من 5`} /> : <Tag t="لسه" />} onPress={() => go(`/team/review?user=${x.user}`)} />) : <Empty icon="star" t="مفيش حد تقيّمه الشهر ده" />)}</Q>
    </Page>
  );
}
