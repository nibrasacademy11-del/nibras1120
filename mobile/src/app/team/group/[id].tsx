// One group: how full it is, its lectures, its members, and its conversation
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Empty, Gap, Page, Q, Row, Seg, T, Tag } from '@/kit';
import { count, date, ltr, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { go, openFileOf, when } from '@/lib/team';
import { Ini, Two } from '@/screens/team/parts';
import { RUN } from '../programs';

export default function GroupPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery<{ item: any }>(`/api/v2/groups/${id}`, { fresh: 60 });
  const lec = useQuery<{ items: any[] }>(`/api/v2/groups/${id}/lectures`, { fresh: 30 });
  const mem = useQuery<{ held: number; items: any[] }>(`/api/v2/groups/${id}/members`, { fresh: 60 });
  const [at, setAt] = useState('lectures');
  const live = (mem.data?.items || []).filter((x) => !x.removedAt);
  const rate = live.length ? Math.round(live.reduce((n, x) => n + (x.rate || 0), 0) / live.length) : 0;
  return (
    <Page t={q.data?.item.nameAr || 'المجموعة'} home="/team/programs" refresh={{ refreshing: q.refreshing, refresh: () => { q.refresh(); lec.refresh(); mem.refresh(); } }}>
      <Q q={q}>{({ item: g }) => (
        <>
          <T c="ink2">{[g.program?.titleAr, g.instructor].filter(Boolean).join(' · ')}</T>
          <T size={14} c="ink3">{[RUN[g.status]?.[0], g.startDate ? `من ${date(g.startDate)}` : '', g.schedule].filter(Boolean).join(' · ')}</T>
          <Two items={[{ t: 'المتدربين', n: num(g.members), s: g.capacity ? `من ${num(g.capacity)} مكان` : '' }, { t: 'متوسط الحضور', n: `${num(rate)}%`, s: count(mem.data?.held || 0, ['محاضرة', 'محاضرتين', 'محاضرات', 'محاضرة']) }]} />
          <Row icon="messages-square" k="br" t="محادثة المجموعة" s="رسائل المتدربين، وردود الفريق" onPress={() => go(`/team/chat/${id}`)} />
          <Gap h={8} /><Seg at={at} onPick={setAt} items={[{ k: 'lectures', t: 'المحاضرات' }, { k: 'members', t: 'المتدربين' }]} /><Gap h={6} />
          {at === 'lectures' ? <Q q={lec}>{(d) => (d.items.length ? d.items.map((x) => { const next = new Date(x.startsAt) > new Date(); return <Row key={x._id} icon="video" k={x.status === 'cancelled' ? 'bad' : next ? 'br' : ''} t={x.titleAr} s={when(x.startsAt)} arrow={false} end={x.status === 'cancelled' ? <Tag k="bad" t="ملغية" /> : next ? (x.zoom?.joinUrl ? <Tag k="ok" t="الرابط جاهز" /> : <Tag k="bad" t="من غير رابط" />) : <Tag t={`حضر ${num(x.attendance?.present || 0)}`} />} onPress={() => go(`/team/lecture/${x._id}`)} />; }) : <Empty icon="video" t="لسه مفيش محاضرات" top={16} />)}</Q>
            : <Q q={mem}>{() => (live.length ? live.map((x) => <Row key={x._id} lead={<Ini n={x.customer.name} />} t={x.customer.name} s={`${ltr(x.customer.customerNo)} · حضر ${num(x.attended)} من ${num(mem.data?.held)}`} end={<T f="d" c={x.rate < 50 ? 'bad' : 'ink'}>{num(x.rate || 0)}%</T>} arrow={false} onPress={x.customer.canOpen ? () => openFileOf(x.customer._id, 'enrollments') : undefined} />) : <Empty icon="users-round" t="المجموعة لسه فاضية" top={16} />)}</Q>}
        </>
      )}</Q>
    </Page>
  );
}
