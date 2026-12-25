// The first sign-in with a password the management gave: it has to be changed before anything else
import { router } from 'expo-router';
import { Btn, Page, T, toast } from '@/kit';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { PasswordForm } from '@/screens/password';

export default function NewPassword() {
  const { t } = useI18n();
  const { signOut } = useSession();
  return (
    <Page t={t('كلمة مرور جديدة', 'A new password')} onBack={() => { signOut(); }}>
      <T c="ink2" style={{ marginBottom: 20 }}>{t('دخلت بكلمة مرور مؤقتة. اختر كلمة مرور لا يعرفها غيرك.', 'You signed in with a temporary password. Choose one only you know.')}</T>
      <PasswordForm temp onDone={() => { toast(t('تم تغيير كلمة المرور', 'Password changed')); router.replace('/'); }} />
      <Btn t={t('تسجيل الخروج', 'Sign out')} k="t" onPress={() => { signOut(); }} style={{ marginTop: 10 }} />
    </Page>
  );
}
