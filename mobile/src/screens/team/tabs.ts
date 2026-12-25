// The five places of each position's bar
import { goBack, type IconName } from '@/kit';
import { useTeam, type Role } from '@/lib/team';

const ICON: Record<string, IconName> = { today: 'calendar-check', customers: 'contact', tasks: 'list-checks', alerts: 'bell', people: 'users-round', desk: 'message-circle-warning', approvals: 'badge-check', admin: 'layout-grid', me: 'user-round' };
const BIG = [['today', 'الرئيسية'], ['customers', 'العملاء'], ['approvals', 'الموافقات'], ['people', 'الفريق'], ['admin', 'الإدارة']] as const;
const bar = (k: string, t: string) => [['today', 'اليوم'], ['customers', 'العملاء'], [k, t], ['alerts', 'التنبيهات'], ['me', 'حسابي']] as const;
const BARS: Record<Role, readonly (readonly [string, string])[]> = {
  super_admin: BIG, assistant: BIG, team_manager: bar('people', 'فرقي'), team_leader: bar('people', 'فريقي'), customer_service: bar('desk', 'الطلبات'), employee: bar('tasks', 'المهام'),
};
export const ALL_TABS = Object.keys(ICON);
export const barOf = (r: Role) => (BARS[r] || BARS.employee).map(([k, t]) => ({ k, t, icon: ICON[k] }));
// A page of the bar that is not in this person's own bar was opened from a link: it gets a way back
export function useTabBack(name: string) {
  const { role } = useTeam();
  return barOf(role).some((x) => x.k === name) ? undefined : () => goBack('/team/today');
}
