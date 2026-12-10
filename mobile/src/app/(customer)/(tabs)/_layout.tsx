// The customer's app: home, lectures, certificates, account.
import { Tabs } from 'expo-router';
import { tabIcon, tabOptions } from '@/components/tab-bar';
import { useI18n } from '@/lib/i18n';

export const unstable_settings = { anchor: 'index' };

export default function CustomerTabs() {
  const { t, rtl } = useI18n();
  return (
    <Tabs screenOptions={tabOptions(rtl)} backBehavior="initialRoute">
      <Tabs.Screen name="index" options={{ title: t('home'), tabBarIcon: tabIcon('home-outline', 'home') }} />
      <Tabs.Screen name="lectures" options={{ title: t('lectures'), tabBarIcon: tabIcon('videocam-outline', 'videocam') }} />
      <Tabs.Screen name="explore" options={{ title: t('programs'), tabBarIcon: tabIcon('school-outline', 'school') }} />
      <Tabs.Screen name="certificates" options={{ title: t('certificates'), tabBarIcon: tabIcon('ribbon-outline', 'ribbon') }} />
      <Tabs.Screen name="account" options={{ title: t('account'), tabBarIcon: tabIcon('person-circle-outline', 'person-circle') }} />
    </Tabs>
  );
}
