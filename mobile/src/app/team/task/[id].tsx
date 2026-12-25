import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Empty, Fail, Field, Gap, Loading, Page, Row, T, Tag } from '@/kit';
import { useQuery } from '@/lib/query';
import { fileTouch, openFileOf, useRun, when, type Task } from '@/lib/team';
import { LaterSheet } from '@/screens/team/sheets';

export default function TaskPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const open = useQuery<{ items: Task[] }>('/api/v2/tasks?status=open');
  const done = useQuery<{ items: Task[] }>(open.data && !open.data.items.some((x) => x._id === id) ? '/api/v2/tasks?status=done' : null);
  const x = [...(open.data?.items || []), ...(done.data?.items || [])].find((y) => y._id === id);
  const { busy, run } = useRun();
  const [text, setText] = useState('');
  const [later, setLater] = useState(false);
  if (!x) return <Page t="مهمة" home="/team/tasks">{open.error ? <Fail e={open.error} retry={open.reload} /> : !open.data || (!done.data && !done.error) ? <Loading /> : <Empty icon="list-checks" t="المهمة مش موجودة" s="ممكن تكون اتلغت أو اتنقلت لحد تاني." />}</Page>;
  const over = x.status !== 'open';
  const finish = async () => { if (await run('done', `/api/v2/tasks/${id}`, { method: 'PUT', body: { __v: x.__v, status: 'done', result: text.trim() }, ok: 'المهمة خلصت', touch: ['/api/v2/tasks', '/api/v2/my-day', ...(x.customer ? fileTouch(x.customer._id) : [])] })) router.back(); };
  return (
    <Page t="مهمة" home="/team/tasks" foot={over ? undefined : <><Btn t="خلصت" icon="check" onPress={finish} loading={busy === 'done'} style={{ flex: 1 }} /><Btn k="s" t="أجّلها" onPress={() => setLater(true)} style={{ width: 116 }} /></>}>
      <T v="h1" size={22} style={{ marginTop: 4 }}>{x.title}</T>
      <T c="ink2" style={{ marginTop: 2 }}>{[x.dueAt ? when(x.dueAt) : 'من غير موعد', x.createdBy && x.createdBy._id !== x.assignee?._id ? `من ${x.createdBy.name}` : ''].filter(Boolean).join(' · ')}</T>
      {over ? <View style={{ alignItems: 'flex-start', marginTop: 10 }}><Tag k={x.status === 'done' ? 'ok' : 'bad'} t={x.status === 'done' ? 'خلصت' : 'ملغية'} /></View> : null}
      <Gap h={8} />
      {x.customer ? <Row icon="user-round" t={x.customer.nameAr} s="ملف العميل" onPress={() => openFileOf(x.customer?._id || '')} /> : null}
      {x.assignee ? <Row icon="users-round" t={x.assignee.name} s="مسندة إلى" arrow={false} /> : null}
      {x.description ? <T lh={28} style={{ marginVertical: 12 }}>{x.description}</T> : null}
      <Gap h={10} />
      {over ? (x.result ? <T lh={28}>النتيجة: {x.result}</T> : null) : <Field label="النتيجة" lines={4} value={text} onChange={setText} placeholder={x.customer ? 'اكتب اللي حصل، وهيتسجّل في ملف العميل' : 'اكتب اللي حصل'} />}
      <LaterSheet open={later} onClose={() => setLater(false)} task={x} />
    </Page>
  );
}
