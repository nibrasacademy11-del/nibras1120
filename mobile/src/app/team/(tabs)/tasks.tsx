// Tasks: today's and what is late, what is coming, and what is done
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Empty, Q, Seg, T } from '@/kit';
import { dayKey, todayKey } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { useTeam, type Task } from '@/lib/team';
import { Fab } from '@/screens/team/jobs';
import { TabHead } from '@/screens/team/parts';
import { useTabBack } from '@/screens/team/tabs';
import { TaskLine } from '@/screens/team/task-line';

export default function Tasks() {
  const { big, leads } = useTeam();
  const p = useLocalSearchParams<{ of?: string; assignee?: string; name?: string }>();
  const back = useTabBack('tasks');
  const { bottom } = useSafeAreaInsets();
  const [at, setAt] = useState('now');
  const [all, setAll] = useState(false);
  const many = big || leads;
  const scope = p.assignee ? `assignee=${p.assignee}` : many && all ? '' : 'mine=1';
  const q = useQuery<{ items: Task[] }>(`/api/v2/tasks?${scope}&status=${at === 'done' ? 'done' : 'open'}`, { fresh: 20 });
  const today = todayKey();
  const now = (x: Task) => !!x.dueAt && dayKey(x.dueAt) <= today;
  return (
    <View style={{ flex: 1 }}>
      <Body bottom={96 + bottom} refresh={q}>
        <TabHead t={p.assignee ? `مهام ${p.name || 'الموظف'}` : 'المهام'} back={back} />
        <View style={{ paddingHorizontal: 20, paddingTop: 10, gap: 10 }}>
          <Seg at={at} onPick={setAt} items={[{ k: 'now', t: 'النهارده' }, { k: 'next', t: 'الجاية' }, { k: 'done', t: 'خلصت' }]} />
          {many && !p.assignee ? <Seg at={all ? 'all' : 'mine'} onPick={(k) => setAll(k === 'all')} items={[{ k: 'mine', t: 'مهامي' }, { k: 'all', t: big ? 'كل الفريق' : 'فريقي' }]} /> : null}
        </View>
        <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>
          <Q q={q}>{(d) => {
            const l = d.items.filter((x) => (at === 'done' ? true : at === 'now' ? now(x) : !now(x))).sort((a, b) => (at === 'done' ? +new Date(b.completedAt || 0) - +new Date(a.completedAt || 0) : +new Date(a.dueAt || 8e15) - +new Date(b.dueAt || 8e15)));
            const later = d.items.length - l.length;
            if (!l.length) return <Empty icon="circle-check" t={at === 'now' ? 'مفيش مهام للنهارده' : at === 'next' ? 'مفيش مهام جاية' : 'لسه مفيش مهام خلصت'} s={at === 'now' && later ? `عندك ${later} في «الجاية».` : 'ضيف مهمة من زرار الزيادة تحت.'} top={30} />;
            return <>{l.map((x) => <TaskLine key={x._id} x={x} who={all || !!p.assignee} />)}{l.length >= 200 ? <T size={13.5} c="ink3" center>آخر 200 مهمة</T> : null}</>;
          }}</Q>
        </View>
      </Body>
      <Fab />
    </View>
  );
}
