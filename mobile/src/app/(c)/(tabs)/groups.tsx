import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Btn, Clock, Fail, Loading, T, Void, useTheme } from '@/kit';
import { useAppConfig } from '@/lib/config';
import { useI18n } from '@/lib/i18n';
import { useMyGroups } from '@/lib/mine';
import { useSession } from '@/lib/session';
import { GroupRows } from '@/screens/chat';
import { Gate } from '@/screens/learn-bits';
import { useTalk } from '@/screens/talk';

export default function Groups() {
  const { t } = useI18n();
  const { c } = useTheme();
  const top = useSafeAreaInsets().top;
  const { me } = useSession();
  const { features } = useAppConfig();
  const q = useMyGroups(15);
  const talk = useTalk();
  if (!me) return <Gate photo="team" pos="50% 30%" h={430} t={t('مجموعتك في انتظارك', 'Your group is waiting')} s={t('لكل دفعة محادثة تجمعك بالمحاضر وزملائك، ومعها الملفات والمواعيد والتصويت.', 'Every class has a chat with the lecturer and your classmates, with files, times and polls.')} />;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: top + 2 }}>
      <Clock />
      <View style={{ minHeight: 52, justifyContent: 'center', paddingHorizontal: 20 }}><T v="h1" accessibilityRole="header">{t('المجموعات', 'Groups')}</T></View>
      <Body px={20} refresh={{ refreshing: q.refreshing, refresh: q.refresh }}>
        {!features.groups ? <Void icon="messages-square" t={t('المجموعات قريباً', 'Groups are coming')} s={t('محادثة دفعتك تُفتح هنا قريباً. الآن تواصل معنا على واتساب.', 'Your class chat opens here soon. For now, reach us on WhatsApp.')}><Btn glyph="wa" t={t('واتساب الأكاديمية', 'Academy WhatsApp')} onPress={() => talk()} /></Void>
          : q.data ? (q.data.items.length ? <GroupRows items={q.data.items} to="/chat" /> : <Void icon="messages-square" t={t('لا توجد مجموعات بعد', 'No groups yet')} s={t('عند انضمامك إلى دفعة تظهر محادثتها هنا.', 'When you join a class, its chat shows here.')} />)
          : q.error ? <Fail e={q.error} retry={q.reload} /> : <Loading />}
      </Body>
    </View>
  );
}
