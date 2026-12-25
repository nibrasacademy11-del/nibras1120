import { router } from 'expo-router';
import { useState } from 'react';
import { Btn, Err, Field, Link, Rw, T } from '@/kit';
import { errorText } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { writeJson } from '@/lib/kv';
import { useSession } from '@/lib/session';
import { AuthPage, TeamDoor } from '@/screens/auth';

export default function Login() {
  const { t, lang } = useI18n();
  const { signIn } = useSession();
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const enter = async () => {
    if (!email.trim() || !pass) { setErr(t('اكتب البريد وكلمة المرور.', 'Write your email and password.')); return; }
    setBusy(true); setErr('');
    try { await signIn(email, pass); writeJson('welcomed', true); router.replace('/'); } catch (e) { setErr(errorText(e, lang)); setBusy(false); }
  };
  return (
    <AuthPage t={t('أهلاً بعودتك', 'Welcome back')} s={t('نفس حسابك على موقع نبراس', 'The same account as the Nibras website')}>
      <Field label={t('البريد الإلكتروني', 'Email')} type="email" value={email} onChange={setEmail} placeholder="name@example.com" textContentType="username" autoComplete="email" returnKeyType="next" />
      <Field label={t('كلمة المرور', 'Password')} secure value={pass} onChange={setPass} textContentType="password" autoComplete="current-password" returnKeyType="go" onSubmitEditing={enter} />
      <Link t={t('نسيت كلمة المرور؟', 'Forgot your password?')} onPress={() => router.push('/forgot')} style={{ alignSelf: 'flex-start', marginTop: -12 }} />
      <Err t={err} />
      <Btn t={t('دخول', 'Sign in')} onPress={enter} loading={busy} />
      <Rw g={6} style={{ justifyContent: 'center' }}><T c="ink2">{t('ليس لديك حساب؟', 'No account yet?')}</T><Link t={t('أنشئ حساباً', 'Create one')} onPress={() => router.replace('/register')} /></Rw>
      <TeamDoor />
    </AuthPage>
  );
}
