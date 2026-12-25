import { router } from 'expo-router';
import { useState } from 'react';
import { Btn, Err, Field, Link, Phone, Rw, T } from '@/kit';
import { api, errorText } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { writeJson } from '@/lib/kv';
import { useSession } from '@/lib/session';
import { AuthPage } from '@/screens/auth';

export default function Register() {
  const { t, lang } = useI18n();
  const { signIn } = useSession();
  const [f, set] = useState({ nameAr: '', nameEn: '', phone: '', email: '', password: '' });
  const [err, setErr] = useState<{ at: string; m: string }>({ at: '', m: '' });
  const [busy, setBusy] = useState(false);
  const put = (k: keyof typeof f) => (v: string) => { set((o) => ({ ...o, [k]: v })); if (err.at === k) setErr({ at: '', m: '' }); };
  const save = async () => {
    const need = (['nameAr', 'nameEn', 'phone', 'email'] as const).find((k) => !f[k].trim());
    if (need) { setErr({ at: need, m: t('هذه الخانة مطلوبة.', 'This one is needed.') }); return; }
    if (f.nameAr.trim().split(/\s+/).length < 3) { setErr({ at: 'nameAr', m: t('اكتب الاسم كاملاً كما في جواز السفر، فهو الاسم الذي يُطبع على الشهادة.', 'Write your full name as in your passport; it is printed on the certificate.') }); return; }
    if (f.password.length < 8) { setErr({ at: 'password', m: t('كلمة المرور 8 أحرف على الأقل.', 'At least 8 characters.') }); return; }
    setBusy(true); setErr({ at: '', m: '' });
    try {
      await api('/api/auth/register', { method: 'POST', body: { ...f, email: f.email.trim(), lang }, auth: false });
      await signIn(f.email, f.password);
      writeJson('welcomed', true);
      router.replace('/');
    } catch (e: any) { setErr({ at: e?.data?.field || (/email|البريد/i.test(e?.message || '') ? 'email' : 'all'), m: errorText(e, lang) }); setBusy(false); }
  };
  const e = (k: string) => (err.at === k ? err.m : null);
  return (
    <AuthPage t={t('أنشئ حسابك', 'Create your account')} s={t('مرة واحدة، يعمل على التطبيق والموقع', 'Once, for the app and the website')}>
      <Field label={t('الاسم رباعي بالعربية', 'Full name in Arabic')} hint={t('كما في جواز السفر', 'as in the passport')} value={f.nameAr} onChange={put('nameAr')} placeholder="محمد أحمد علي حسن" error={e('nameAr')} />
      <Field label={t('الاسم رباعي بالإنجليزية', 'Full name in English')} ltr value={f.nameEn} onChange={put('nameEn')} placeholder="Mohamed Ahmed Ali Hassan" autoCapitalize="words" error={e('nameEn')} />
      <Phone label={t('رقم الجوال', 'Mobile')} value={f.phone} onChange={put('phone')} error={e('phone')} />
      <Field label={t('البريد الإلكتروني', 'Email')} type="email" value={f.email} onChange={put('email')} placeholder="name@example.com" autoComplete="email" error={e('email')} />
      <Field label={t('كلمة المرور', 'Password')} hint={t('8 أحرف على الأقل', 'at least 8 characters')} secure value={f.password} onChange={put('password')} autoComplete="new-password" textContentType="newPassword" error={e('password')} />
      <Err t={e('all')} />
      <Btn t={t('إنشاء الحساب', 'Create the account')} onPress={save} loading={busy} />
      <T v="sm" c="ink3" center>{t('بإنشاء الحساب توافق على ', 'By creating an account you accept the ')}<T v="sm" f="b" c="brt" onPress={() => router.push('/policy/terms' as any)}>{t('الشروط', 'terms')}</T>{t(' و', ' and the ')}<T v="sm" f="b" c="brt" onPress={() => router.push('/policy/privacy' as any)}>{t('سياسة الخصوصية', 'privacy policy')}</T>.</T>
      <Rw g={6} style={{ justifyContent: 'center' }}><T c="ink2">{t('لديك حساب؟', 'Have an account?')}</T><Link t={t('سجّل الدخول', 'Sign in')} onPress={() => router.replace('/login')} /></Rw>
    </AuthPage>
  );
}
