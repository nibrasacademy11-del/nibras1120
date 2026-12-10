// The staff CRM: today, customers, follow-ups, account. Same permissions as the portal.
import { Tabs } from 'expo-router';
import { tabIcon, tabOptions } from '@/components/tab-bar';
import { useI18n } from '@/lib/i18n';

export const unstable_settings = { anchor: 'index' };

export default function StaffTabs() {
  const { t, rtl } = useI18n();
  return (
    <Tabs screenOptions={tabOptions(rtl)} backBehavior="initialRoute">
      <Tabs.Screen name="index" options={{ title: t('today'), tabBarIcon: tabIcon('today-outline', 'today') }} />
      <Tabs.Screen name="customers" options={{ title: t('customers'), tabBarIcon: tabIcon('people-outline', 'people') }} />
      <Tabs.Screen name="tasks" options={{ title: t('tasks'), tabBarIcon: tabIcon('checkmark-done-outline', 'checkmark-done') }} />
      <Tabs.Screen name="account" options={{ title: t('account'), tabBarIcon: tabIcon('person-circle-outline', 'person-circle') }} />
    </Tabs>
  );
}
