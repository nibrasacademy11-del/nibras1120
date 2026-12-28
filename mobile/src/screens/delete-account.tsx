// Deleting the account from the phone (28 Dec 2026): it asks for the password, waits 30 days in which it
// can be kept, then the server erases it. The same request as on the website's profile page.
import { useState } from 'react';
import { Btn, Cl, Err, Field, Row, Sheet, T, ask, toast } from '@/kit';
import { api, errorText } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';

const day = (d: string, lang: string) => new Date(d).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export function DeleteAccountRow() {
  const { t, lang } = useI18n();
  const { me, refresh } = useSession();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const due = me?.user.deletion?.dueAt;
  const close = () => { setOpen(false); setPw(''); setErr(''); };
  const send = async () => {
    if (!pw) { setErr(t('اكتب كلمة المرور.', 'Write your password.')); return; }
    setBusy(true); setErr('');
    try {
      await api('/api/v2/me/deletion', { method: 'POST', body: { password: pw } });
      close();
      toast(t('وصل طلبك. يُحذف الحساب بعد 30 يوماً', 'Your request arrived. The account is deleted after 30 days'));
      await refresh().catch(() => null);
    } catch (e) { setErr(errorText(e, lang)); }
    setBusy(false);
  };
  const keep = async () => {
    if (!due || !await ask({ t: t('الاحتفاظ بحسابك؟', 'Keep your account?'), s: t('يُلغى طلب الحذف، ويبقى حسابك كما هو.', 'The request is cancelled and your account stays as it is.'), yes: t('إلغاء طلب الحذف', 'Cancel the request') })) return;
    try {
      await api('/api/v2/me/deletion', { method: 'DELETE' });
      toast(t('أُلغي الطلب، وحسابك باقٍ', 'The request was cancelled. Your account stays'));
      await refresh().catch(() => null);
    } catch (e) { toast(errorText(e, lang), true); }
  };
  return (
    <>
      {due
        ? <Row icon="trash-2" k="bad" badT t={t(`سيُحذف حسابك يوم ${day(due, lang)}`, `Your account is deleted on ${day(due, lang)}`)} s={t('اضغط لإلغاء الطلب والاحتفاظ بحسابك', 'Press to cancel and keep it')} onPress={keep} />
        : <Row icon="trash-2" k="bad" badT t={t('حذف الحساب', 'Delete the account')} s={t('يُحذف نهائياً بعد 30 يوماً', 'Deleted for good after 30 days')} onPress={() => setOpen(true)} />}
      <Sheet open={open} onClose={close} t={t('حذف الحساب', 'Delete the account')}>
        <Cl g={18}>
          <T c="ink2">{t('يُحذف حسابك وبياناتك الشخصية نهائياً بعد 30 يوماً. حتى ذلك الوقت يعمل كالمعتاد ويمكنك إلغاء الطلب. تبقى سجلات المدفوعات والشهادات الصادرة.', 'Your account and personal data are deleted for good after 30 days. Until then it works as usual and you can cancel. Payment records and issued certificates are kept.')}</T>
          <Field label={t('كلمة المرور للتأكيد', 'Your password, to confirm')} secure value={pw} onChange={setPw} autoComplete="current-password" onSubmitEditing={send} />
          <Err t={err} />
          <Btn k="r" t={t('أطلب حذف حسابي', 'Ask to delete my account')} onPress={send} loading={busy} />
        </Cl>
      </Sheet>
    </>
  );
}
