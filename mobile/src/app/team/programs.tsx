// Today's lectures, the running groups, and the academy's programmes
import { useState } from 'react';
import { Empty, Find, Gap, Page, Q, Row, Seg, Tag } from '@/kit';
import { count, date, money, near, norm, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { go, useDay } from '@/lib/team';
import { H, LectureRow } from '@/screens/team/parts';
import { TYPE, type Prog } from './enroll/[id]';

export type GroupRow = { _id: string; nameAr: string; program: { _id: string; titleAr: string } | null; status: string; startDate: string; members: number; capacity: number; schedule: string; instructor: string; nextLecture: { _id: string; startsAt: string; titleAr: string } | null };
export const RUN: Record<string, readonly [string, '' | 'ok' | 'go' | 'bad']> = { planned: ['لسه', ''], open: ['مفتوحة', 'go'], running: ['شغالة', 'ok'], completed: ['خلصت', ''], cancelled: ['ملغية', 'bad'] };
export default function Programs() {
  const day = useDay();
  const [at, setAt] = useState('groups');
  const [s, setS] = useState('');
  const groups = useQuery<{ items: GroupRow[] }>('/api/v2/groups', { fresh: 60 });
  const progs = useQuery<{ items: Prog[] }>(at === 'programs' ? '/api/v2/programs?limit=300' : null, { fresh: 600 });
  return (
    <Page t="البرامج والمحاضرات" home="/team/admin" refresh={groups}>
      {day.data?.lectures?.length ? <><H t="محاضرات النهارده" top={4} />{day.data.lectures.map((l) => <LectureRow key={l.id} l={l} onPress={() => go(`/team/lecture/${l.id}`)} />)}<Gap h={14} /></> : null}
      <Seg at={at} onPick={setAt} items={[{ k: 'groups', t: 'المجموعات' }, { k: 'programs', t: 'البرامج' }]} /><Gap h={10} />
      {at === 'groups' ? <Q q={groups}>{(d) => (d.items.length ? d.items.map((x) => <Row key={x._id} icon="users-round" k={x.status === 'running' ? 'br' : ''} t={x.nameAr} s={[x.program?.titleAr, count(x.members, ['متدرب', 'متدربين', 'متدربين', 'متدرب']), x.nextLecture ? `الجاية ${near(x.nextLecture.startsAt, 'ar', true)}` : x.startDate ? `من ${date(x.startDate)}` : ''].filter(Boolean).join(' · ')} slines={2} end={<Tag t={RUN[x.status]?.[0] || ''} k={RUN[x.status]?.[1]} />} arrow={false} onPress={() => go(`/team/group/${x._id}`)} />) : <Empty icon="users-round" t="لسه مفيش مجموعات" s="المجموعات بتتعمل من الـ CRM على الكمبيوتر." />)}</Q>
        : <><Find value={s} onChange={setS} placeholder="ابحث باسم البرنامج" /><Gap h={6} /><Q q={progs}>{(d) => { const l = d.items.filter((x) => norm(`${x.titleAr} ${x.titleEn}`).includes(norm(s))); return l.length ? l.map((x) => <Row key={x._id} icon="graduation-cap" t={x.titleAr} lines={2} s={[TYPE[x.type], x.duration, count(x.modules, ['محور', 'محورين', 'محاور', 'محور'])].filter(Boolean).join(' · ')} arrow={false} end={<Tag t={x.price ? money(x.price, x.currency) : num(0)} />} onPress={() => go(`/team/program/${x._id}`)} />) : <Empty t="مفيش برنامج بالاسم ده" />; }}</Q></>}
    </Page>
  );
}
