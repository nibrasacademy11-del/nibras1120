// What the customer owes, has paid, and their receipts. Paying opens the website, signed in.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Btn, Cl, Cover, F1, Icon, List, Loading, N, Note, OX, Page, Price, Q, Row, Rw, Sq, Sqi, T, Tag, Void, toast, type TagKind } from '@/kit';
import { SELLS } from '@/lib/shop';
import { errorText } from '@/lib/api';
import { seePrograms } from '@/lib/browse';
import { useCatalog } from '@/lib/catalog';
import { count, curName, date, ltr, money, num } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { dues, useMyEnrollments, useMyFinance } from '@/lib/mine';
import { touch, useQuery } from '@/lib/query';
import { emptyCart } from '@/lib/saved';
import { useSession } from '@/lib/session';
import { openPayments, openSignedIn } from '@/lib/web';
import { STATUS } from '@/screens/learn-bits';

type Sent = { id: string; at: string; status: 'waiting' | 'recorded' | 'rejected'; amount: number | null; reason?: string };
export default function Orders() {
  const { t, lang } = useI18n();
  const { sent } = useLocalSearchParams<{ sent?: string }>();
  const { me } = useSession();
  const fin = useMyFinance(), enr = useMyEnrollments();
  const files = useQuery<{ items: Sent[] }>(me ? '/api/v2/my/receipts' : null);
  const { get } = useCatalog();
  const [busy, setBusy] = useState('');
  useEffect(() => { if (sent) { emptyCart(); touch('/api/v2/my/'); } }, [sent]);
  const web = async (key: string, f: () => Promise<unknown>) => { setBusy(key); try { await f(); touch('/api/v2/my/finance', '/api/v2/my/receipts'); } catch (e) { toast(errorText(e, lang), true); } setBusy(''); };
  const done = sent ? (
    <Rw g={12} style={{ padding: 16, borderRadius: 18, marginBottom: 18, backgroundColor: '#17653f' }}><Icon n="circle-check" s={26} c="#fff" /><F1><T f="b" c="#fff">{t('وصل طلبك', 'Your order has arrived')}</T><T v="sm" c="#d9efe3">{t('يراجعه فريق نبراس ويتواصل معك على رقمك.', 'The Nibras team reviews it and contacts you on your number.')}</T></F1></Rw>
  ) : null;
  const title = SELLS ? t('طلباتي والمدفوعات', 'My payments') : t('إيصالاتي وبرامجي', 'My receipts and programs');
  if (!me) return <Page t={title}>{done}<Void icon="receipt-text" t={t('ادخل بحسابك', 'Sign in')} s={SELLS ? t('بعد تسجيل الدخول تتابع طلباتك وأقساطك وإيصالاتك من هنا.', 'After signing in, you follow your orders, instalments and receipts here.') : t('بعد تسجيل الدخول تجد إيصالاتك وبرامجك هنا.', 'After signing in, your receipts and programs are here.')}><Btn t={t('تسجيل الدخول', 'Sign in')} onPress={() => router.push('/login')} /></Void></Page>;
  const refresh = () => { fin.refresh(); enr.refresh(); files.refresh(); };
  const TAG: Record<Sent['status'], [string, TagKind]> = { waiting: [t('قيد المراجعة', 'In review'), 'go'], recorded: [t('سُجّل', 'Recorded'), 'ok'], rejected: [t('لم يُقبل', 'Not accepted'), 'bad'] };
  return (
    <Page t={title} refresh={{ refreshing: fin.refreshing, refresh }}>
      {done}
      <Q q={fin} load={<Loading />}>
        {(f) => {
          const open = dues(f), items = enr.data?.items || [];
          if (!f.charges.length && !f.payments.length && !items.length && !files.data?.items.length) return sent ? null : <Void icon="receipt-text" t={t('لا توجد طلبات بعد', 'No orders yet')} s={t('بعد إرسال طلب التسجيل ستتابع حالته من هنا.', 'After you send a registration, you follow it here.')}><Btn t={t('تصفّح البرامج', 'Browse the programs')} onPress={() => seePrograms()} /></Void>;
          return (
            <>
              <Cl g={12}>
                {(SELLS ? f.byCurrency : []).map((b) => (
                  <View key={b.currency} style={{ padding: 20, borderRadius: 22, backgroundColor: OX }}>
                    <T size={13.5} c="#ecd9cf">{b.remaining > 0 ? t('المتبقي عليك', 'You still owe') : t('سددت الرسوم كاملة', 'You have paid in full')}</T>
                    <Rw g={8} style={{ alignItems: 'baseline' }}><N size={38} lh={50} c="#fff">{num(b.remaining > 0 ? b.remaining : b.paid)}</N><T f="s" c="#eac784">{curName(b.currency, lang)}</T></Rw>
                    <View style={{ marginTop: 14, marginBottom: 10 }}><Sq n={8} done={b.charged ? Math.min(8, (b.paid / b.charged) * 8) : 0} big light now={false} /></View>
                    <Rw style={{ justifyContent: 'space-between' }}><T v="sm" c="#ecd9cf">{t('مدفوع', 'Paid')} <T v="sm" f="ds" c="#fff">{ltr(num(b.paid))}</T></T><T v="sm" c="#ecd9cf">{t('الإجمالي', 'Total')} <T v="sm" f="ds" c="#fff">{ltr(num(b.charged))}</T></T></Rw>
                  </View>
                ))}
              </Cl>
              {SELLS && open.length ? (
                <>
                  <Btn icon="credit-card" t={t('ادفع من الموقع', 'Pay on the website')} loading={busy === 'pay'} onPress={() => web('pay', () => openPayments(lang))} style={{ marginTop: 14 }} />
                  <T v="xs" c="ink3" center style={{ marginTop: 8 }}>{t('نفتح لك صفحة مدفوعاتك على موقع نبراس، وأنت مسجّل الدخول، وترفع إيصال التحويل من هناك.', 'We open your payments page on the Nibras website, signed in. You send a transfer receipt from there.')}</T>
                </>
              ) : null}
              {SELLS && f.charges.some((ch) => ch.installmentStatus?.length) ? <T v="h2" style={{ marginTop: 26, marginBottom: 4 }}>{t('الأقساط', 'Instalments')}</T> : null}
              {(SELLS ? f.charges : []).filter((ch) => ch.installmentStatus?.length).map((ch) => (
                <View key={ch._id} style={{ marginBottom: 8 }}>
                  {f.charges.length > 1 ? <T v="sm" f="b" c="ink3" style={{ marginTop: 8 }}>{ch.description}</T> : null}
                  <List>
                    {ch.installmentStatus.map((i) => {
                      const paid = i.remaining <= 0, late = !paid && open.some((x) => x.id === `${ch._id}:${i.no}` && x.late);
                      return (
                        <Rw key={i.no} g={14} style={{ minHeight: 64, paddingVertical: 9 }}>
                          <Sqi n={paid ? 'check' : 'clock'} k={paid ? 'ok' : late ? 'bad' : 'go'} />
                          <F1><T f="b" size={15.5}>{t(`القسط ${i.no}`, `Instalment ${i.no}`)}</T><T size={13.5} c="ink3">{date(i.dueDate, lang)}</T></F1>
                          <View style={{ alignItems: 'flex-end' }}><Price n={i.amount} cur={ch.currency} /><T v="xs" f="b" c={paid ? 'ok' : late ? 'bad' : 'gk'}>{paid ? t('مدفوع', 'Paid') : late ? t('متأخر', 'Overdue') : i.paid > 0 ? t(`باقي ${num(i.remaining)}`, `${num(i.remaining)} left`) : t('لم يُدفع', 'Not paid')}</T></View>
                        </Rw>
                      );
                    })}
                  </List>
                </View>
              ))}
              {SELLS && files.data?.items.length ? (
                <>
                  <T v="h2" style={{ marginTop: 26, marginBottom: 4 }}>{t('إيصالات أرسلتها', 'Receipts you sent')}</T>
                  <List>{files.data.items.map((x) => <Row key={x.id} icon="receipt-text" t={x.amount ? num(x.amount) : t('إيصال تحويل', 'Transfer receipt')} s={x.reason ? `${date(x.at, lang)} · ${x.reason}` : date(x.at, lang)} end={<Tag k={TAG[x.status]?.[1]} t={TAG[x.status]?.[0] || x.status} />} />)}</List>
                </>
              ) : null}
              {f.payments.length ? (
                <>
                  <T v="h2" style={{ marginTop: 28, marginBottom: 4 }}>{t('الإيصالات', 'Receipts')}</T>
                  <List>{f.payments.map((p) => <Row key={p._id} icon="file-text" t={t(`إيصال ${ltr(p.receiptNo)}`, `Receipt ${p.receiptNo}`)} s={`${money(p.amount, p.currency, lang)} · ${date(p.paidAt, lang)}`} arrow={false} end={SELLS ? <Icon n="download" s={20} c="ink3" /> : undefined} onPress={SELLS ? () => web(p._id, () => openSignedIn(`/portal/payments/${p._id}`)) : undefined} />)}</List>
                </>
              ) : null}
              {items.length ? (
                <>
                  <T v="h2" style={{ marginTop: 28, marginBottom: 4 }}>{t(count(items.length, ['برنامجي', 'برنامجاي', 'برامجي', 'برامجي']), 'My programs')}</T>
                  <List>{items.map((e) => { const p = get(e.program), s = STATUS[e.status]; return <Rw key={e._id} g={14} style={{ minHeight: 72, paddingVertical: 9 }}><Cover p={p || { level: 'course', key: 'professional', image: '' }} size={52} /><F1><T f="b" size={15.5} lh={24} lines={2}>{t(e.programTitleAr, e.programTitleEn || e.programTitleAr)}</T><T size={13.5} c="ink3">{ltr(e.enrollmentNo)}{s ? ` · ${s[lang]}` : ''}</T></F1></Rw>; })}</List>
                </>
              ) : null}
              <Note style={{ marginTop: 24 }}>{t('تصدر الشهادة بعد إتمام متطلبات البرنامج وسداد الرسوم كاملة.', 'The certificate is issued after you finish the program and pay the full fee.')}</Note>
              <Row icon="scroll" t={t('سياسة الاسترداد', 'Refund policy')} s={t('متى تُسترد الرسوم وكيف', 'When and how fees are refunded')} onPress={() => router.push('/policy/refund' as any)} />
            </>
          );
        }}
      </Q>
    </Page>
  );
}
