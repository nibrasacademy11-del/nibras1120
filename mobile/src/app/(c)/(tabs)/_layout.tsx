import { Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import { BarRoom, GOLD, NavIcon, TabBar } from '@/kit';
import { planReminders, showNew } from '@/lib/alerts';
import { useI18n } from '@/lib/i18n';
import { clock12, lectureReminders, useMyAlerts, useMyGroups, useMyLectures, useRemind } from '@/lib/mine';

export const unstable_settings = { initialRouteName: 'home' };
export default function CustomerTabs() {
  const { t, lang } = useI18n();
  const groups = useMyGroups(30);
  const alerts = useMyAlerts(60);
  const lectures = useMyLectures();
  const [remind] = useRemind();
  useEffect(() => { if (alerts.data) showNew(alerts.data.items).catch(() => {}); }, [alerts.data]);
  useEffect(() => { if (lectures.data) planReminders(remind ? lectureReminders(lectures.data, t, (d) => clock12(d, lang)) : []).catch(() => {}); }, [lectures.data, remind, t, lang]);
  const items = [['home', t('الرئيسية', 'Home')], ['programs', t('البرامج', 'Programs')], ['learn', t('تعلّمي', 'Learning')], ['groups', t('المجموعات', 'Groups')], ['me', t('حسابي', 'Me')]]
    .map(([name, x]) => ({ name, t: x, icon: (on: boolean, color: string) => <NavIcon k={name} on={on} c={color} back={GOLD} />, badge: name === 'groups' ? groups.data?.unread || 0 : 0 }));
  return (
    <BarRoom><Tabs screenOptions={{ headerShown: false }} tabBar={(p) => <TabBar {...p} items={items} />}>
      {items.map((x) => <Tabs.Screen key={x.name} name={x.name} />)}
    </Tabs></BarRoom>
  );
}
