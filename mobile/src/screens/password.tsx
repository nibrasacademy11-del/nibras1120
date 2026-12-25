// Changing the password: from the settings, and by force after the management set a temporary one
import { useState } from 'react';
import { Btn, Cl, Err, Field } from '@/kit';
import { api, errorText } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';

export function PasswordForm({ temp, onDone }: { temp?: boolean; onDone: () => void }) {
  const { t, lang } = useI18n();
  const { adopt } = useSession();
  const [now, setNow] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!now) { setErr(t('اكتب كلمة المرور الحالية.', 'Write your current password.')); return; }
    if (next.length < 8) { setErr(t('كلمة المرور الجديدة 8 أحرف على الأقل.', 'The new password needs at least 8 characters.')); return; }
    if (next !== again) { setErr(t('الكلمتان الجديدتان غير متطابقتين.', 'The two new passwords are not the same.')); return; }
    setBusy(true); setErr('');
    try {
      const r = await api<{ token?: string }>('/api/v2/me/password', { method: 'POST', body: { currentPassword: now, newPassword: next, lang } });
      if (r.token) await adopt(r.token);
      onDone();
    } catch (e) { setErr(errorText(e, lang)); setBusy(false); }
  };
  return (
    <Cl g={18}>
      <Field label={temp ? t('كلمة المرور المؤقتة', 'The temporary password') : t('كلمة المرور الحالية', 'Current password')} secure value={now} onChange={setNow} autoComplete="current-password" />
      <Field label={t('كلمة المرور الجديدة', 'New password')} hint={t('8 أحرف على الأقل', 'at least 8 characters')} secure value={next} onChange={setNext} autoComplete="new-password" />
      <Field label={t('اكتبها مرة ثانية', 'Write it again')} secure value={again} onChange={setAgain} autoComplete="new-password" onSubmitEditing={save} />
      <Err t={err} />
      <Btn t={t('حفظ كلمة المرور', 'Save the password')} onPress={save} loading={busy} />
    </Cl>
  );
}
