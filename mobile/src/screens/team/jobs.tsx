// Today's work: the customers to reach, each once, with the reason; and the plus button
import { useState } from 'react';
import { View } from 'react-native';
import { WINEB, Chip, Empty, Hs, Icon, Row, Sheet, T, Tap, useBarSpace } from '@/kit';
import { ago, count, ltr, near, time } from '@/lib/format';
import { SENT, WHY, go, openFileOf, sums, type Job, type Reason } from '@/lib/team';
import { JobBtn, JobCard, Reach } from './parts';
import { LogSheet, TaskSheet, WaSheet, type Who } from './sheets';

export function reasonText(r: Reason) {
  if (r.kind === 'receipt') return `بعت إيصال تحويل، ${ago(r.at!, 'ar', true)}`;
  if (r.kind === 'waiting') return `${SENT[r.sent || ''] || 'كتب من الموقع'}${r.text ? `: ${r.text}` : ''}`;
  if (r.kind === 'overdue') return `قسط ${sums(r.amounts)} متأخر ${count(r.days || 0, ['يوم', 'يومين', 'أيام', 'يوم'])}`;
  if (r.kind === 'soon') return `قسط ${sums(r.amounts)} ميعاده ${near(r.at!, 'ar', true)}`;
  if (r.kind === 'followup') return `متابعة ${near(r.at!, 'ar', true)} ${time(r.at!)}: ${r.title}`;
  return `اتسجل ${ago(r.at!, 'ar', true)} ولسه محدش كلمه`;
}
export function Jobs({ items }: { items: Job[] }) {
  const [why, setWhy] = useState('');
  const [log, setLog] = useState<Job | null>(null);
  const [wa, setWa] = useState<Job | null>(null);
  const kinds = Object.keys(WHY).map((k) => [k, items.filter((x) => x.reasons.some((r) => r.kind === k)).length] as const).filter(([, n]) => n);
  const at = kinds.some(([k]) => k === why) ? why : '';
  const list = at ? items.filter((x) => x.reasons.some((r) => r.kind === at)) : items;
  if (!items.length) return <Empty icon="circle-check" t="مفيش حد مستنيك دلوقتي" s="أول ما عميل يكتب أو ييجي ميعاد متابعة هتلاقيه هنا." top={14} />;
  const who = (x: Job | null): Who => ({ id: x?.id || '', name: x?.nameAr || '' });
  return (
    <View>
      {kinds.length > 1 ? <Hs g={8} style={{ paddingBottom: 14 }}><Chip t="الكل" n={items.length} on={!at} onPress={() => setWhy('')} />{kinds.map(([k, n]) => <Chip key={k} t={WHY[k][2]} n={n} on={at === k} onPress={() => setWhy(at === k ? '' : k)} />)}</Hs> : null}
      <View style={{ paddingHorizontal: 20, gap: 14 }}>
        {list.map((x) => {
          const first = (at && x.reasons.find((r) => r.kind === at)) || x.reasons[0], w = WHY[first.kind] || WHY.fresh;
          return (
            <JobCard key={x.id} n={x.nameAr} s={ltr(x.customerNo)} tag={w[0]} k={w[1]} onPress={x.canOpen ? () => openFileOf(x.id) : undefined}
              line={<View style={{ gap: 3 }}>{[first, ...x.reasons.filter((r) => r !== first)].map((r, i) => <T key={i} f={i ? 'r' : 's'} size={i ? 14 : 15} lh={i ? 22.5 : 25.5} c={i ? 'ink2' : 'ink'} lines={3}>{reasonText(r)}</T>)}</View>}>
              {first.kind === 'receipt' ? <JobBtn k="p" icon="receipt-text" t="راجع الإيصال" onPress={() => go(`/team/receipts?customer=${x.id}`)} /> : <JobBtn icon="pencil" t="سجّل مكالمة" onPress={() => setLog(x)} />}
              <Reach phone={x.phone} onWa={() => setWa(x)} />
            </JobCard>
          );
        })}
      </View>
      <LogSheet open={!!log} onClose={() => setLog(null)} who={who(log)} followups={(log?.reasons || []).filter((r) => r.kind === 'followup').map((r) => ({ id: r.id!, __v: r.__v! }))} />
      <WaSheet open={!!wa} onClose={() => setWa(null)} who={who(wa)} />
    </View>
  );
}

// The plus: what is added most, from the screens where work is done
export function Fab() {
  const room = useBarSpace();
  const [open, set] = useState(false);
  const [task, setTask] = useState(false);
  const to = (p: string) => { set(false); go(p); };
  return (
    <>
      <Tap onPress={() => set(true)} accessibilityLabel="إضافة" style={{ position: 'absolute', bottom: 14 + room, end: 18, width: 60, height: 60, borderRadius: 18, alignItems: 'center', justifyContent: 'center', ...WINEB, boxShadow: '0 12px 24px -8px rgba(82,8,24,.55)' }}><Icon n="plus" s={28} c="#fff" /></Tap>
      <Sheet open={open} onClose={() => set(false)} t="ضيف">
        <Row icon="user-round-plus" k="br" t="عميل جديد" s="مكالمة، أو زيارة، أو معرفة" onPress={() => to('/team/new-customer')} />
        <Row icon="phone" t="سجّل مكالمة" s="دوّر على العميل وسجّل من ملفه" onPress={() => to('/team/find')} />
        <Row icon="list-checks" t="مهمة" onPress={() => { set(false); setTimeout(() => setTask(true), 260); }} />
        <Row icon="share-2" k="go" t="ابعت لينكي الخاص" onPress={() => to('/team/link')} />
      </Sheet>
      <TaskSheet open={task} onClose={() => setTask(false)} />
    </>
  );
}
