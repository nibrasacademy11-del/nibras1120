import { useState } from 'react';
import { F1, Icon, T, Tap, buzz, useTheme } from '@/kit';
import { near, time } from '@/lib/format';
import { useNow } from '@/lib/now';
import { go, useRun, type Task } from '@/lib/team';
import { View } from 'react-native';

// A task: tick it done from the list, or open it to write what happened
export function TaskLine({ x, who }: { x: Pick<Task, '_id' | '__v' | 'title' | 'dueAt'> & Partial<Task>; who?: boolean }) {
  const { c } = useTheme();
  const now = useNow();
  const { busy, run } = useRun();
  const [done, setDone] = useState(false);
  const late = !!x.dueAt && new Date(x.dueAt).getTime() < now && x.status !== 'done';
  const over = done || x.status === 'done';
  const tick = async () => {
    if (over || busy) return;
    buzz(); setDone(true);
    if (!await run('t', `/api/v2/tasks/${x._id}`, { method: 'PUT', body: { __v: x.__v, status: 'done' }, ok: 'المهمة خلصت', touch: ['/api/v2/tasks', '/api/v2/my-day'] })) setDone(false);
  };
  const s = [x.customer?.nameAr, who ? x.assignee?.name : '', x.dueAt ? `${late ? 'متأخرة من ' : ''}${near(x.dueAt, 'ar', true)} ${time(x.dueAt)}` : 'من غير موعد'].filter(Boolean).join(' · ');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 8 }}>
      <Tap onPress={tick} disabled={over} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: over }} accessibilityLabel={`خلصت: ${x.title}`} style={{ width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: over ? 0 : 2, borderColor: c.ink3, backgroundColor: over ? c.br : 'transparent' }}>{over ? <Icon n="check" s={18} c="#fff" w={2.6} /> : null}</Tap>
      <Tap onPress={() => go(`/team/task/${x._id}`)} scale={0.99} style={{ flex: 1, minWidth: 0 }}><F1><T f="b" size={15.5} lh={24} lines={2} c={over ? 'ink3' : 'ink'}>{x.title}</T><T f={late ? 'b' : 'r'} size={13.5} lh={21} c={late ? 'bad' : 'ink3'} lines={1}>{s}</T></F1></Tap>
    </View>
  );
}
