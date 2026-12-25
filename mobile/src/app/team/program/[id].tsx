// One programme: its price, and the lectures given to everyone enrolled in it
import { useLocalSearchParams } from 'expo-router';
import { Empty, Page, Q, Row, T } from '@/kit';
import { count, money, near, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { go, when } from '@/lib/team';
import { H, Two } from '@/screens/team/parts';
import { TYPE, type Prog } from '../enroll/[id]';

export default function ProgramPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const all = useQuery<{ items: Prog[] }>('/api/v2/programs?limit=300', { fresh: 600 });
  const q = useQuery<{ enrolled: number; items: any[] }>(`/api/v2/programs/${id}/lectures`, { fresh: 30 });
  const p = all.data?.items.find((x) => x._id === id);
  return (
    <Page t="البرنامج" home="/team/programs" refresh={q}>
      {p ? <><T v="h1" size={22}>{p.titleAr}</T><T c="ink2" style={{ marginTop: 3 }}>{[TYPE[p.type], p.duration, count(p.modules, ['محور', 'محورين', 'محاور', 'محور'])].filter(Boolean).join(' · ')}</T></> : null}
      <Q q={q}>{(d) => (
        <>
          <Two items={[{ t: 'المسجلين', n: num(d.enrolled), s: 'متدرب' }, { t: 'السعر', n: p ? money(p.price, p.currency) : '', s: p?.pdfPrice ? `PDF: ${money(p.pdfPrice, p.currency)}` : undefined }]} />
          <H t="محاضرات البرنامج" />
          {d.items.length ? d.items.map((x) => <Row key={x._id} icon="video" k={x.status === 'cancelled' ? 'bad' : new Date(x.startsAt) > new Date() ? 'br' : ''} t={x.titleAr} s={x.status === 'cancelled' ? 'ملغية' : new Date(x.startsAt) > new Date() ? when(x.startsAt) : `${near(x.startsAt, 'ar', true)} · حضر ${num(x.attendance?.present || 0)}`} onPress={() => go(`/team/lecture/${x._id}`)} />) : <Empty t="مفيش محاضرات للبرنامج كله" s="ممكن تكون المحاضرات جوه مجموعاته." top={10} />}
        </>
      )}</Q>
    </Page>
  );
}
