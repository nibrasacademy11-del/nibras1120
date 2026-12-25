// The first screen, built for the position: whom to reach today, what waits, how the month goes
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Link, Q, Rw, Sec, T, Tag } from '@/kit';
import { count, monthName, parts } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { go, useDay, useTeam, type Day } from '@/lib/team';
import { ELIGIBLE } from '@/screens/team/desk';
import { Fab, Jobs } from '@/screens/team/jobs';
import { Hello } from '@/screens/team/hello';
import { GoalBox, LectureRow, NeedGrid, Presence, type Need } from '@/screens/team/parts';
import { MemberRow, TeamRow, usePeople, usePresent } from '@/screens/team/people-bits';
import { Punch } from '@/screens/team/punch';
import { TaskLine } from '@/screens/team/task-line';
import { useWaiting } from '@/screens/team/waiting';
import { OwnerHome } from '@/screens/team/owner-home';

const thisMonth = () => monthName(parts(Date.now()).m);

function Lectures({ d }: { d: Day }) {
  const { can } = useTeam();
  if (!d.lectures) return null;
  return <><Sec t="محاضرات النهارده" top={26} /><View style={{ paddingHorizontal: 20 }}>{d.lectures.length ? d.lectures.map((l) => <LectureRow key={l.id} l={l} onPress={can('programs.view', 'all') ? () => go(`/team/lecture/${l.id}`) : undefined} />) : <T c="ink3">مفيش محاضرات النهارده.</T>}</View></>;
}
const Work = ({ d, t = 'شغل النهارده' }: { d: Day; t?: string }) => (
  <>
    <Sec t={t} top={26} tag={d.items.length ? <Tag k="go" t={count(d.items.length, ['عميل واحد', 'عميلين', 'عملاء', 'عميل'])} /> : null} />
    <Jobs items={d.items} />
    {d.tasks.length ? <><Sec t="مهامك" more="الكل" onMore={() => go('/team/tasks')} /><View style={{ paddingHorizontal: 20 }}>{d.tasks.map((x) => <TaskLine key={x.id} x={{ _id: x.id, __v: x.__v, title: x.title, dueAt: x.at }} />)}</View></> : null}
  </>
);

function LeaderTop() {
  const { role } = useTeam();
  const w = useWaiting();
  const p = usePeople();
  const late = (p.data?.members || []).reduce((n, m) => n + m.tasks.overdue, 0);
  const all: Need[] = [
    { n: w.n.access, t: 'تصاريح مستنية', hot: w.n.access > 0, onPress: () => go('/team/access') },
    { n: w.n.receipts, t: 'إيصالات تحويل', hot: w.n.receipts > 0, onPress: () => go('/team/receipts') },
    { n: late, t: 'مهام متأخرة في الفريق', onPress: () => go('/team/people') },
    ...(w.leaves.data ? [{ n: w.n.leaves, t: 'طلبات إجازة', onPress: () => go('/team/leaves') }] : []),
  ];
  const day = useDay().data;
  return (
    <>
      <NeedGrid items={all} />
      <Sec t={role === 'team_manager' ? 'فرقي دلوقتي' : 'فريقي دلوقتي'} more="التفاصيل" onMore={() => go('/team/people')} top={26} />
      <View style={{ paddingHorizontal: 20 }}>
        {role === 'team_manager' ? (p.data?.teams || []).map((x) => <TeamRow key={x._id} x={x} g={day?.target.teams.find((g) => g.id === x._id)} n={(p.data?.members || []).filter((m) => m.team === x._id).length} />)
          : (p.data?.members || []).filter((m) => !m.isMe).slice(0, 4).map((m) => <MemberRow key={m.user} m={m} g={day?.target.members.find((g) => g.id === m.user)} />)}
        {p.data && !p.data.members.length ? <T c="ink3">لسه مفيش أعضاء في الفريق.</T> : null}
      </View>
    </>
  );
}
function ServiceTop({ d }: { d: Day }) {
  const certs = useQuery<{ items: { unpaid: unknown[] | null; noCharge: boolean }[] }>(ELIGIBLE, { fresh: 60 });
  const ready = (certs.data?.items || []).filter((y) => !y.unpaid?.length && !y.noCharge).length;
  const x = d.desk || { webOrders: 0, complaints: 0, dataRequests: 0 };
  return <NeedGrid items={[{ n: x.webOrders, t: 'طلبات من الموقع', hot: x.webOrders > 0, onPress: () => go('/team/desk?at=web') }, { n: x.complaints, t: 'شكاوى مفتوحة', hot: x.complaints > 0, onPress: () => go('/team/desk?at=complaints') }, { n: x.dataRequests, t: 'تعديل بيانات', onPress: () => go('/team/desk?at=data') }, { n: ready, t: 'شهادات جاهزة للإصدار', hot: ready > 0, onPress: () => go('/team/desk?at=certs') }]} />;
}
function ChiefTop() {
  const w = useWaiting();
  const present = usePresent();
  return (
    <>
      <NeedGrid items={[{ n: w.cash, t: 'موافقات فلوس', hot: w.cash > 0, onPress: () => go('/team/approvals') }, { n: w.n.leaves, t: 'طلبات إجازة', onPress: () => go('/team/approvals?at=leaves') }, { n: w.n.access, t: 'تصاريح مستنية', onPress: () => go('/team/approvals?at=access') }, { n: w.n.data, t: 'تعديل بيانات', onPress: () => go('/team/approvals?at=data') }]} />
      {present.data ? <><Rw px={20} style={{ marginTop: 26, marginBottom: 14, justifyContent: 'space-between' }}><T v="h2">الفريق دلوقتي</T><Link t="الكل" arrow onPress={() => go('/team/people')} /></Rw><View style={{ paddingHorizontal: 20 }}><Presence counts={present.data.counts} /></View></> : null}
    </>
  );
}

export default function Today() {
  const { owner, role, leads, service, big } = useTeam();
  const q = useDay();
  const { bottom } = useSafeAreaInsets();
  if (owner) return <OwnerHome />;
  const g = leads ? q.data?.target.teams : q.data?.target.me ? [q.data.target.me] : [];
  return (
    <View style={{ flex: 1 }}>
      <Body bottom={96 + bottom} refresh={q}>
        <Hello>
          {(g || []).map((x) => <GoalBox key={x.id} g={x} t={leads ? `هدف ${x.name}` : `هدف ${thisMonth()}`} onPress={() => go(leads ? '/team/people' : '/team/goal')} />)}
          <Punch />
        </Hello>
        <Q q={q}>{(d) => (
          <>
            {leads ? <LeaderTop /> : service ? <ServiceTop d={d} /> : big ? <ChiefTop /> : null}
            <Lectures d={d} />
            {big && !d.items.length && !d.tasks.length ? null : <Work d={d} t={role === 'employee' ? 'شغل النهارده' : 'شغلي أنا'} />}
          </>
        )}</Q>
      </Body>
      <Fab />
    </View>
  );
}
