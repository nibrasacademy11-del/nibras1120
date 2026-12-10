// A new customer account, from the app: the same rules as the website (Arabic name in Arabic
// letters, English name in English, the mobile in digits), then signed in straight away.
import { useState } from 'react';
import { Button, Card, Muted, Screen } from '@/components/nibras-ui';
import { FormError, Input } from '@/components/form';
import { ScreenHeader } from '@/components/screen-header';
import { Space } from '@/constants/brand';
import { api, pickMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';

export default function Register() {
  const { t, lang } = useI18n();
  const { signIn } = useSession();
  const [f, setF] = useState({ nameAr: '', nameEn: '', phone: '', email: '', password: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const submit = async () => {
    setError('');
    if (!f.nameAr.trim() || !f.email.trim() || !f.phone.trim() || !f.password) return setError(t('rgFill'));
    if (f.password.length < 8) return setError(t('rgShort'));
    if (f.password !== f.confirm) return setError(t('rgMismatch'));
    setBusy(true);
    try {
      await api('/api/auth/register', { method: 'POST', auth: false, body: { nameAr: f.nameAr.trim(), nameEn: f.nameEn.trim(), phone: f.phone.trim(), email: f.email.trim(), password: f.password, lang } });
      await signIn(f.email, f.password);
    } catch (e: any) {
      setError(pickMessage(e?.message || '', lang));
      setBusy(false);
    }
  };
  return (
    <Screen>
      <ScreenHeader title={t('rgTitle')} />
      <Muted>{t('rgHint')}</Muted>
      <Card style={{ gap: Space.md }}>
        <Input label={t('rgNameAr')} value={f.nameAr} onChangeText={set('nameAr')} autoComplete="name" hint={t('rgNameArHint')} />
        <Input label={t('rgNameEn')} value={f.nameEn} onChangeText={set('nameEn')} ltr hint={t('rgNameEnHint')} />
        <Input label={t('phone')} value={f.phone} onChangeText={set('phone')} ltr keyboardType="phone-pad" autoComplete="tel" placeholder="+966 5x xxx xxxx" />
        <Input label={t('email')} value={f.email} onChangeText={set('email')} ltr keyboardType="email-address" autoComplete="email" />
        <Input label={t('password')} value={f.password} onChangeText={set('password')} ltr secure autoComplete="new-password" hint={t('rgShort')} />
        <Input label={t('rgConfirm')} value={f.confirm} onChangeText={set('confirm')} ltr secure autoComplete="new-password" />
        <FormError text={error} />
        <Button title={busy ? t('signingIn') : t('rgSubmit')} onPress={submit} busy={busy} />
      </Card>
    </Screen>
  );
}
