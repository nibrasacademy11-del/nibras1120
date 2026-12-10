// Forgotten password: the reset link goes to the email, the same as on the website.
import { useState } from 'react';
import { Button, Card, Muted, Screen } from '@/components/nibras-ui';
import { FormError, FormOk, Input } from '@/components/form';
import { ScreenHeader } from '@/components/screen-header';
import { Space } from '@/constants/brand';
import { api, pickMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

export default function Forgot() {
  const { t, lang } = useI18n();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const submit = async () => {
    setError('');
    setDone('');
    if (!email.trim()) return setError(t('fgFill'));
    setBusy(true);
    try {
      const r = await api<{ message: string }>('/api/auth/forgot-password', { method: 'POST', auth: false, body: { email: email.trim(), lang } });
      setDone(r.message || t('fgSent'));
    } catch (e: any) {
      setError(pickMessage(e?.message || '', lang));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen>
      <ScreenHeader title={t('forgot')} />
      <Muted>{t('fgHint')}</Muted>
      <Card style={{ gap: Space.md }}>
        <Input label={t('email')} value={email} onChangeText={setEmail} ltr keyboardType="email-address" autoComplete="email" />
        <FormError text={error} />
        <FormOk text={done} />
        <Button title={t('fgSend')} onPress={submit} busy={busy} />
      </Card>
    </Screen>
  );
}
