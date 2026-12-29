import { Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import { BarRoom, Icon, TabBar, useTheme } from '@/kit';
import { showNew } from '@/lib/alerts';
import { useDay, useTeam } from '@/lib/team';
import { ALL_TABS, barOf } from '@/screens/team/tabs';
import { useStaffAlerts, useWaiting } from '@/screens/team/waiting';

export const unstable_settings = { initialRouteName: 'today' };
export default function TeamTabs() {
  const { role, service } = useTeam();
  const alerts = useStaffAlerts(45);
  const waiting = useWaiting();
  const day = useDay();
  const { c } = useTheme();
  useEffect(() => { if (alerts.data) showNew(alerts.data.items).catch(() => {}); }, [alerts.data]);
  const d = day.data?.desk;
  const badge: Record<string, number> = { alerts: alerts.data?.unread || 0, approvals: waiting.all, desk: service && d ? d.webOrders + d.complaints + d.dataRequests : 0 };
  const items = barOf(role).map((x) => ({ name: x.k, t: x.t, icon: (_on: boolean, color: string) => <Icon n={x.icon} s={25} c={color} />, badge: badge[x.k] || 0 }));
  return (
    <BarRoom><Tabs backBehavior="history" screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }} tabBar={(p) => <TabBar {...p} items={items} team />}>
      {ALL_TABS.map((k) => <Tabs.Screen key={k} name={k} />)}
    </Tabs></BarRoom>
  );
}
