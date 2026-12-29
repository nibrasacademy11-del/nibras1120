// The customer's receipts and programs. A receipt opens on the website's own paper, to keep as a PDF.
import { router } from 'expo-router';
import { useState } from 'react';
import { Btn, Cover, F1, Icon, List, Loading, Note, Page, Q, Row, Rw, T, Void, toast } from '@/kit';
import { errorText } from '@/lib/api';
import { seePrograms } from '@/lib/browse';
import { useCatalog } from '@/lib/catalog';
import { date, ltr, money } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useMyEnrollments, useMyFinance } from '@/lib/mine';
import { useSession } from '@/lib/session';
import { openSignedIn, receiptPath } from '@/lib/web';
import { STATUS } from '@/screens/learn-bits';

export default function Receipts() {
  const { t, lang } = useI18n();
  const { me } = useSession();
  const fin = useMyFinance(), enr = useMyEnrollments();
  const { get } = useCatalog();
  const [busy, setBusy] = useState('');
  const title = t('إيصالاتي وبرامجي', 'My receipts and programs');
  if (!me) return <Page t={title}><Void icon="receipt-text" t={t('ادخل بحسابك', 'Sign in')} s={t('بعد تسجيل الدخول تجد إيصالاتك وبرامجك هنا.', 'After signing in, your receipts and programs are here.')}><Btn t={t('تسجيل الدخول', 'Sign in')} onPress={() => router.push('/login')} /></Void></Page>;
  const open = async (id: string) => {
    if (busy) return;
    setBusy(id);
    try { await openSignedIn(receiptPath(id, lang)); } catch (e) { toast(errorText(e, lang), true); }
    setBusy('');
  };
  const items = enr.data?.items || [];
  return (
    <Page t={title} refresh={{ refreshing: fin.refreshing, refresh: () => { fin.refresh(); enr.refresh(); } }}>
      <Q q={fin} load={<Loading />}>
        {(f) => (!f.payments.length && !items.length ? (
          <Void icon="receipt-text" t={t('لا توجد إيصالات بعد', 'No receipts yet')} s={t('إيصالاتك والبرامج المسجّلة باسمك تظهر هنا.', 'Your receipts and the programs in your name show here.')}><Btn t={t('تصفّح البرامج', 'Browse the programs')} onPress={() => seePrograms()} /></Void>
        ) : (
          <>
            {f.payments.length ? (
              <>
                <T v="h2" style={{ marginTop: 6, marginBottom: 4 }}>{t('الإيصالات', 'Receipts')}</T>
                <List>{f.payments.map((p) => <Row key={p._id} icon="file-text" t={t(`إيصال ${ltr(p.receiptNo)}`, `Receipt ${p.receiptNo}`)} s={busy === p._id ? t('جارٍ فتح الإيصال…', 'Opening the receipt…') : `${money(p.amount, p.currency, lang)} · ${date(p.paidAt, lang)}`} arrow={false} end={<Icon n="download" s={20} c="ink3" />} onPress={() => open(p._id)} />)}</List>
              </>
            ) : null}
            {items.length ? (
              <>
                <T v="h2" style={{ marginTop: 28, marginBottom: 4 }}>{t('برامجي', 'My programs')}</T>
                <List>{items.map((e) => { const p = get(e.program), s = STATUS[e.status]; return <Rw key={e._id} g={14} style={{ minHeight: 72, paddingVertical: 9 }}><Cover p={p || { level: 'course', key: 'professional', image: '' }} size={52} /><F1><T f="b" size={15.5} lh={24} lines={2}>{t(e.programTitleAr, e.programTitleEn || e.programTitleAr)}</T><T size={13.5} c="ink3">{ltr(e.enrollmentNo)}{s ? ` · ${s[lang]}` : ''}</T></F1></Rw>; })}</List>
              </>
            ) : null}
            <Note style={{ marginTop: 24 }}>{t('تصدر الشهادة بعد إتمام متطلبات البرنامج وسداد الرسوم كاملة.', 'The certificate is issued after you finish the program and pay the full fee.')}</Note>
            <Row icon="scroll" t={t('سياسة الاسترداد', 'Refund policy')} s={t('متى تُسترد الرسوم وكيف', 'When and how fees are refunded')} onPress={() => router.push('/policy/refund' as any)} />
          </>
        ))}
      </Q>
    </Page>
  );
}
