// The team at a glance: members and teams with this month's goal
import { View } from 'react-native';
import { F1, Row, Sqi, T, Tap } from '@/kit';
import { count, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { go, useTeam, type Goal } from '@/lib/team';
import { GoalBar, Ini, percent } from './parts';

export type Member = { user: string; employeeNo: string; name: string; jobTitle: string; team: string; isMe: boolean; tasks: { open: number; overdue: number; doneMonth: number }; attendanceRate: number | null; review: any };
export type TeamInfo = { _id: string; nameAr: string; department?: string; leader?: string; manager?: string; iLead?: boolean };
export const usePeople = () => { const { can } = useTeam(); return useQuery<{ teams: TeamInfo[]; members: Member[]; canInvite: boolean }>(can('teams.view', 'team') ? '/api/v2/my-team' : null, { fresh: 60 }); };
export type Present = { date: string; counts: { in: number; left: number; not_in: number; leave: number; late: number }; items: { user: string; name: string; team: string; state: string; checkIn: string | null; checkOut: string | null; lateMinutes: number }[] };
export const usePresent = () => { const { can } = useTeam(); return useQuery<Present>(can('attendance.view', 'team') ? '/api/v2/attendance/today' : null, { fresh: 60 }); };

const End = ({ g, late }: { g?: Goal; late?: number }) => <View style={{ alignItems: 'flex-end' }}>{g ? <T f="d" size={15} lh={22}>{percent(g)}%</T> : null}{late ? <T f="b" size={13} lh={19} c="bad">{num(late)} متأخرة</T> : null}</View>;
export function MemberRow({ m, g, s, k = '' }: { m: Member; g?: Goal; s?: string; k?: 'ok' | 'go' | 'bad' | '' }) {
  return (
    <Tap onPress={() => go(`/team/member/${m.user}`)} scale={0.985} style={{ flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 68, paddingVertical: 9 }}>
      <Ini n={m.name} k={k} /><F1><T f="b" size={15.5} lh={24} lines={1}>{m.name}</T><T size={13.5} lh={21} c="ink3" lines={1}>{s || m.jobTitle || 'عضو في الفريق'}</T>{g ? <View style={{ marginTop: 6 }}><GoalBar g={g} /></View> : null}</F1><End g={g} late={m.tasks.overdue} />
    </Tap>
  );
}
export function TeamRow({ x, g, n }: { x: TeamInfo; g?: Goal; n: number }) {
  const s = `${x.leader ? `القائد: ${x.leader}` : 'من غير قائد'} · ${count(n, ['عضو واحد', 'عضوين', 'أعضاء', 'عضو'])}`;
  if (!g) return <Row icon="users-round" k="br" t={x.nameAr} s={s} onPress={() => go(`/team/people?team=${x._id}`)} />;
  return (
    <Tap onPress={() => go(`/team/people?team=${x._id}`)} scale={0.985} style={{ flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 68, paddingVertical: 9 }}>
      <Sqi n="users-round" k="br" /><F1><T f="b" size={15.5} lh={24} lines={1}>{x.nameAr}</T><T size={13.5} lh={21} c="ink3" lines={1}>{s}</T><View style={{ marginTop: 6 }}><GoalBar g={g} /></View></F1><End g={g} />
    </Tap>
  );
}
