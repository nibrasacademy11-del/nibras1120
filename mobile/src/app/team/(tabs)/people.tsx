// The team: all of it for the management, a leader's own team (or teams) for the others
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Body, Chip, Empty, F1, Hs, Ib, Q, Row, Rw, Seg, T } from '@/kit';
import { num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { PRESENCE, go, monthNow, monthText, roleName, useDay, useTeam } from '@/lib/team';
import { leaveText } from '@/screens/team/approvals';
import { HireSheet, InviteSheet, useTeams } from '@/screens/team/hire';
import { GoalBar, H, Ini, InkBox, InkHead, Presence, TabHead, goalText } from '@/screens/team/parts';
import { MemberRow, usePeople, usePresent, type Present } from '@/screens/team/people-bits';
import { useTabBack } from '@/screens/team/tabs';
import { useWaiting } from '@/screens/team/waiting';

export type Employee = { _id: string; __v: number; user: { _id: string; email: string; role: string; status: string } | null; employeeNo: string; nameAr: string; jobTitle: string; team: { _id: string; nameAr: string } | null; department: { _id: string; nameAr: string } | null; phone: string; hireDate: string; status: string; leftAt?: string | null };
const here = (p: Present | null | undefined, user?: string) => { const x = p?.items.find((y) => y.user === user); if (!x) return null; const w = PRESENCE[x.state]; return { t: x.lateMinutes ? `متأخر ${num(x.lateMinutes)} دقيقة` : w?.[0] || '', k: (x.lateMinutes ? 'go' : x.state === 'in' ? 'ok' : x.state === 'not_in' ? 'bad' : '') as 'ok' | 'go' | 'bad' | '' }; };
export default function People() { const { big, leads } = useTeam(); return big ? <Everyone /> : leads ? <Mine /> : <Redirect href="/team/today" />; }

function Everyone() {
  const p = useLocalSearchParams<{ team?: string }>();
  const back = useTabBack('people');
  const present = usePresent();
  const teams = useTeams();
  const q = useQuery<{ items: Employee[] }>('/api/v2/employees?limit=300', { fresh: 60 });
  const w = useWaiting();
  const [tab, setTab] = useState<{ from?: string; k: string }>({ from: p.team, k: p.team || '' });
  const at = tab.from === p.team ? tab.k : p.team || '';
  const [hire, setHire] = useState(false);
  const set = (k: string) => setTab({ from: p.team, k });
  const list = teams.data?.items.filter((x) => x.active) || [];
  const team = list.find((x) => x._id === at);
  return (
    <Body refresh={q}>
      <TabHead t="الفريق" back={back}><Ib n="user-round-plus" kind="f" label="ضيف موظف" onPress={() => setHire(true)} /></TabHead>
      {present.data ? <View style={{ paddingHorizontal: 20, paddingTop: 4 }}><Presence counts={present.data.counts} /></View> : null}
      <Hs g={8} style={{ paddingTop: 16, paddingBottom: 6 }}><Chip t="الكل" on={!at} onPress={() => set('')} />{list.map((x) => <Chip key={x._id} t={x.nameAr} on={at === x._id} onPress={() => set(at === x._id ? '' : x._id)} />)}<Chip t="من غير فريق" on={at === 'none'} onPress={() => set(at === 'none' ? '' : 'none')} />{q.data?.items.some((x) => x.status === 'left') ? <Chip t="سابوا الشغل" on={at === 'left'} onPress={() => set(at === 'left' ? '' : 'left')} /> : null}</Hs>
      <View style={{ paddingHorizontal: 20 }}>
        {team ? <T size={14} c="ink3" style={{ marginTop: 6 }}>{team.leader ? `القائد: ${team.leader.name}` : 'من غير قائد'}{team.manager ? ` · المدير: ${team.manager.name}` : ''}</T> : null}
        <Q q={q}>{(d) => {
          const l = d.items.filter((x) => (at === 'left' ? x.status === 'left' : x.status !== 'left' && (!at || (at === 'none' ? !x.team : x.team?._id === at))));
          return l.length ? l.map((x) => { const h = here(present.data, x.user?._id); return <Row key={x._id} lead={<Ini n={x.nameAr} k={h?.k || ''} />} t={x.nameAr} s={[x.user ? roleName(x.user.role) : x.jobTitle || 'من غير حساب دخول', x.team?.nameAr, h?.t].filter(Boolean).join(' · ')} onPress={() => go(`/team/employee/${x._id}`)} />; }) : <Empty icon="users-round" t="مفيش حد هنا" top={20} />;
        }}</Q>
        <H t="إدارة الفريق" />
        <Row icon="calendar-days" t="الإجازات" s={w.n.leaves ? `${num(w.n.leaves)} مستنية الموافقة` : 'مفيش طلبات مستنية'} onPress={() => go('/team/leaves')} />
        <Row icon="clock" t="حضور الشهر" onPress={() => go('/team/attendance-all')} />
        <Row icon="credit-card" t="المرتبات والعمولات" onPress={() => go('/team/payroll')} />
        <Row icon="target" t="الأهداف الشهرية" onPress={() => go('/team/goals')} />
        <Row icon="star" t="التقييم الشهري" onPress={() => go('/team/reviews')} />
      </View>
      <HireSheet open={hire} onClose={() => setHire(false)} />
    </Body>
  );
}

function Mine() {
  const p = useLocalSearchParams<{ team?: string }>();
  const { can, role } = useTeam();
  const back = useTabBack('people');
  const q = usePeople();
  const day = useDay();
  const present = usePresent();
  const w = useWaiting();
  const many = role === 'team_manager';
  const [tab, setTab] = useState<{ from?: string; k: string }>({ from: p.team, k: p.team || '' });
  const [add, setAdd] = useState(false);
  const teams = q.data?.teams || [];
  const at = (tab.from === p.team ? tab.k : p.team) || teams[0]?._id || '';
  const team = teams.find((x) => x._id === at);
  const target = day.data?.target;
  const goal = target?.teams.find((x) => x.id === at);
  const members = (q.data?.members || []).filter((m) => m.team === at && !m.isMe);
  const users = new Set(members.map((m) => m.user));
  const today = present.data ? present.data.items.filter((x) => users.has(x.user)) : [];
  const n = (s: string) => today.filter((x) => x.state === s).length;
  return (
    <Body refresh={q}>
      <InkHead>
        <Rw g={6}>{back ? <Ib n="chevron-right" s={26} kind="w" label="رجوع" onPress={back} /> : null}<F1><T v="h1" size={many ? undefined : 24} lh={36} c="#fff" lines={2} accessibilityRole="header">{many ? 'فرقي' : team?.nameAr || 'فريقي'}</T></F1>{q.data?.canInvite ? <Ib n="user-round-plus" kind="w" label="ضيف عضو" onPress={() => setAdd(true)} /> : null}</Rw>
        {many && teams.length > 1 ? <Seg at={at} onPick={(k) => setTab({ from: p.team, k })} items={teams.map((x) => ({ k: x._id, t: x.nameAr }))} style={{ marginTop: 12 }} /> : null}
        {team ? (
          <InkBox>
            <Rw style={{ justifyContent: 'space-between' }}><T f="b" size={15} c="#fff" lines={1} style={{ flexShrink: 1 }}>{many ? (team.leader ? `القائد: ${team.leader}` : 'من غير قائد') : goal ? 'هدف الشهر' : `${num(members.length)} في الفريق`}</T>{goal ? <T size={14.5} c="#fff"><T f="d" size={15} c="#fff">{goalText(goal)[0]}</T> من {goalText(goal)[1]}</T> : <T size={13.5} c="#d9c4b8">الهدف لسه ما اتحددش</T>}</Rw>
            {goal ? <View style={{ marginTop: 9 }}><GoalBar g={goal} light /></View> : null}
          </InkBox>
        ) : null}
      </InkHead>
      <View style={{ paddingHorizontal: 20, paddingTop: 14 }}>
        <Q q={q}>{() => (!teams.length ? <Empty icon="users-round" t="لسه مفيش فريق باسمك" s="الإدارة بتحدد الفرق من حسابات الدخول." /> : (
          <>
            {today.length ? <Presence counts={{ in: n('in'), left: n('left'), not_in: n('not_in'), leave: n('leave'), late: today.filter((x) => x.lateMinutes > 0).length }} /> : null}
            <H t="الأعضاء" top={20} />
            {members.length ? members.map((m) => { const h = here(present.data, m.user); return <MemberRow key={m.user} m={m} g={target?.members.find((x) => x.id === m.user)} s={h?.t} k={h?.k} />; }) : <Empty t="الفريق لسه فاضي" s="ضيف أول عضو من زرار الإضافة فوق." top={14} />}
          </>
        ))}</Q>
        <H t="طلبات الفريق" />
        {can('leaves.approve', 'team') ? w.leaveItems.slice(0, 2).map((x: any) => <Row key={x._id} icon="calendar-days" k="go" t={`إجازة: ${x.user?.name || ''}`} s={leaveText(x)} onPress={() => go('/team/leaves')} />) : null}
        {w.accessItems.slice(0, 2).map((x: any) => <Row key={x._id || x.id} icon="lock" k="go" t={`تصريح: ${x.requester?.name || ''}`} s={`يفتح ملف ${x.customer?.nameAr || x.customer?.name || ''}`} onPress={() => go('/team/access')} />)}
        {can('leaves.approve', 'team') && !w.leaveItems.length && !w.accessItems.length ? <Row icon="circle-check" k="ok" t="مفيش طلبات مستنية" arrow={false} /> : null}
        {can('enrollments.approve', 'team') ? <Row icon="clipboard-check" t="مراجعة المحاور" onPress={() => go('/team/modules')} /> : null}
        {can('reviews.create', 'team') ? <Row icon="star" k="go" t="التقييم الشهري" s={monthText(monthNow())} onPress={() => go('/team/reviews')} /> : null}
        <Row icon="clock" t="حضور الشهر" onPress={() => go('/team/attendance-all')} />
      </View>
      <InviteSheet open={add} onClose={() => setAdd(false)} teams={teams} at={at} />
    </Body>
  );
}
