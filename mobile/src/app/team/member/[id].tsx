// A member of the leader's team: the goal, the month in four numbers, and their customers
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Empty, F1, Gap, Page, Q, Rw, T } from '@/kit';
import { useQuery } from '@/lib/query';
import { go, useDay, useTeam, type Customer } from '@/lib/team';
import { CustomerRow, GoalBar, H, Ini, NeedGrid, goalText } from '@/screens/team/parts';
import { BOARD, type Board } from '../reviews';
import { usePeople } from '@/screens/team/people-bits';
import { TaskSheet } from '@/screens/team/sheets';

export default function MemberPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { can } = useTeam();
  const q = usePeople();
  const day = useDay();
  const list = useQuery<{ items: Customer[]; total: number }>(`/api/v2/customers?limit=6&owner=${id}`, { fresh: 60 });
  const board = useQuery<Board>(can('reviews.create', 'team') ? BOARD : null, { fresh: 60 });
  const rated = board.data?.items.some((x) => x.user === id);
  const [task, setTask] = useState(false);
  const m = q.data?.members.find((x) => x.user === id);
  const g = day.data?.target.members.find((x) => x.id === id);
  const all = () => go(`/team/customers?owner=${id}&ownerName=${encodeURIComponent(m?.name || '')}`);
  return (
    <Page t={m?.name || 'عضو الفريق'} home="/team/people" refresh={q}>
      <Q q={q}>{() => (!m ? <Empty icon="users-round" t="مش من فريقك" /> : (
        <>
          <Rw g={14} style={{ paddingTop: 4, paddingBottom: 14 }}>
            <Ini n={m.name} s={64} />
            <F1><T f="d" size={18} lh={27}>{m.jobTitle || 'عضو في الفريق'}</T>{g ? <><T size={14.5} c="ink2"><T f="b" size={14.5}>{goalText(g)[0]}</T> من {goalText(g)[1]}</T><View style={{ marginTop: 6 }}><GoalBar g={g} /></View></> : <T size={14} c="ink3">هدف الشهر لسه ما اتحددش</T>}</F1>
          </Rw>
          <NeedGrid px={0} top={4} items={[{ n: list.data?.total ?? 0, t: 'عميل معاه', onPress: all }, { n: m.tasks.doneMonth, t: 'مهمة خلصت الشهر ده', onPress: () => go(`/team/tasks?assignee=${id}&name=${encodeURIComponent(m.name)}`) }, { n: m.tasks.overdue, t: 'مهام متأخرة', hot: m.tasks.overdue > 0, onPress: () => go(`/team/tasks?assignee=${id}&name=${encodeURIComponent(m.name)}`) }, { n: `${m.attendanceRate ?? 0}%`, t: 'حضور الشهر', onPress: () => go('/team/attendance-all') }] as any} />
          <Rw g={10} style={{ marginTop: 16 }}><Btn t="مهمة جديدة" icon="plus" onPress={() => setTask(true)} style={{ flex: 1 }} />{rated ? <Btn k="s" t="قيّم الشهر" icon="star" onPress={() => go(`/team/review?user=${id}`)} style={{ flex: 1 }} /> : null}</Rw>
          <H t="العملاء" />
          {list.data?.items.length ? list.data.items.map((x) => <CustomerRow key={x.id} x={x} />) : list.data ? <Empty t="لسه مفيش عملاء معاه" top={10} /> : null}
          {(list.data?.total || 0) > 6 ? <Btn k="s" t="كل العملاء" onPress={all} style={{ marginTop: 10 }} /> : null}
          <Gap h={14} /><T size={14} c="ink3">المرتب والملف الشخصي مش ظاهرين لقائد الفريق.</T>
          <TaskSheet open={task} onClose={() => setTask(false)} assignee={{ id, name: m.name }} />
        </>
      ))}</Q>
    </Page>
  );
}
