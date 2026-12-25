import { Page, Void, Btn } from '@/kit';
import { router } from 'expo-router';
import { useAppConfig } from '@/lib/config';
import { useI18n } from '@/lib/i18n';
import { useMyAlerts } from '@/lib/mine';
import { useSession } from '@/lib/session';
import { AlertsList, ReadAll } from '@/screens/alerts-list';

export default function Notes() {
  const { t } = useI18n();
  const { me } = useSession();
  const { features } = useAppConfig();
  const q = useMyAlerts();
  if (!me) return <Page t={t('الإشعارات', 'Alerts')}><Void icon="bell" t={t('إشعاراتك هنا', 'Your alerts')} s={t('بعد تسجيل الدخول تصلك مواعيد محاضراتك وأقساطك وشهاداتك.', 'After signing in you are told of your lectures, instalments and certificates.')}><Btn t={t('تسجيل الدخول', 'Sign in')} onPress={() => router.push('/login')} /></Void></Page>;
  if (!features.alerts) return <Page t={t('الإشعارات', 'Alerts')}><Void icon="bell" t={t('الإشعارات قريباً', 'Alerts are coming')} s={t('تصلك مواعيد محاضراتك الآن على هذا الهاتف، وبقية الإشعارات قريباً.', 'Lecture times reach this phone now; the rest is coming.')} /></Page>;
  return <Page t={t('الإشعارات', 'Alerts')} right={<ReadAll q={q} staff={false} />} refresh={{ refreshing: q.refreshing, refresh: q.refresh }}><AlertsList q={q} staff={false} /></Page>;
}
