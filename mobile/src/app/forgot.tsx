import { useState } from 'react';
import { Btn, Err, Field, goBack, Page, T, Void } from '@/kit';
import { api, errorText } from '@/lib/api';
import { ltr } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { AuthPage } from '@/screens/auth';
import { useTalk } from '@/screens/talk';

export default function Forgot() {
  const { t, lang } = useI18n();
  const talk = useTalk();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const send = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setErr(t('اكتب البريد كاملاً.', 'Write the whole email.')); return; }
    setBusy(true); setErr('');
    try { await api('/api/auth/forgot-password', { method: 'POST', body: { email: email.trim(), lang }, auth: false }); setSent(true); } catch (e) { setErr(errorText(e, lang)); }
    setBusy(false);
  };
  if (sent) {
    return (
      <Page t="" onBack={() => goBack('/login')}>
        <Void icon="mail" t={t('تفقّد بريدك', 'Check your email')} s={t(`إن كان هذا البريد مسجلاً عندنا، فستصلك عليه خطوات تعيين كلمة مرور جديدة: ${ltr(email.trim())}`, `If this email has an account with us, the steps to set a new password are on their way: ${email.trim()}`)}>
          <Btn t={t('العودة لتسجيل الدخول', 'Back to sign in')} onPress={() => goBack('/login')} style={{ alignSelf: 'stretch' }} />
          <Btn t={t('لم يصلك؟ أرسله مرة أخرى', 'Nothing arrived? Send it again')} k="t" onPress={send} loading={busy} />
        </Void>
      </Page>
    );
  }
  return (
    <AuthPage t={t('نسيت كلمة المرور؟', 'Forgot your password?')} s={t('نرسل لك رابطاً لتعيين كلمة جديدة', 'We send you a link to set a new one')}>
      <Field label={t('البريد الإلكتروني', 'Email')} type="email" value={email} onChange={setEmail} placeholder="name@example.com" onSubmitEditing={send} />
      <Err t={err} />
      <Btn t={t('أرسل الرابط', 'Send the link')} onPress={send} loading={busy} />
      <Btn t={t('لا أتذكر البريد، ساعدوني', 'I forgot the email, help me')} k="s" glyph="wa" onPress={() => talk(t('مرحباً، لا أتذكر البريد المسجل به حسابي في نبراس.', 'Hello, I do not remember the email of my Nibras account.'))} />
      <T v="sm" c="ink3" center>{t('إن كنت من فريق نبراس فاطلب كلمة مرور جديدة من الإدارة.', 'If you work at Nibras, ask the management for a new password.')}</T>
    </AuthPage>
  );
}
