// A transfer receipt a customer sent: look at it, then record it as a payment or refuse it
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';
import { Btn, Empty, F1, Fail, Icon, Loading, Note, Page, Row, T, Tag, Tap, toast, useTheme } from '@/kit';
import { API_URL, authHeader, errorText } from '@/lib/api';
import { useQuery } from '@/lib/query';
import { openFile } from '@/lib/share';
import { fileTouch, go, openFileOf, useRun, when } from '@/lib/team';
import { WhySheet } from '@/screens/team/sheets';

export type Slip = { id: string; at: string; status: 'waiting' | 'recorded' | 'rejected'; name: string; phone: string; about: string; amount: string; reason: string; isPdf: boolean; customer: { id: string; customerNo: string; nameAr: string; owner: string | null } | null; payment: { id: string; receiptNo: string } | null; decidedBy: string | null };
export const SLIP = { waiting: ['مستني المراجعة', 'go'], recorded: ['اتسجّل دفعة', 'ok'], rejected: ['اترفض', 'bad'] } as const;
export default function ReceiptPage() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery<{ items: Slip[] }>('/api/v2/transfer-receipts?state=all&limit=100');
  const { busy, run } = useRun();
  const [no, setNo] = useState(false);
  const x = q.data?.items.find((y) => y.id === id);
  const path = `/api/v2/transfer-receipts/${id}/file`;
  if (!x) return <Page t="مراجعة الإيصال" home="/team/receipts">{q.error ? <Fail e={q.error} retry={q.reload} /> : q.data && !q.refreshing ? <Empty icon="receipt-text" t="الإيصال مش موجود" s="ممكن يكون اتراجع قبل كده." /> : <Loading />}</Page>;
  const show = () => openFile(path, x.isPdf ? 'receipt.pdf' : 'receipt.jpg', x.isPdf ? 'application/pdf' : 'image/jpeg').catch((e) => toast(errorText(e, 'ar'), true));
  return (
    <Page t="مراجعة الإيصال" home="/team/receipts" foot={x.status === 'waiting' ? <>{x.customer ? <Btn t="سجّلها دفعة" icon="check" onPress={() => go(`/team/pay-in/${x.customer?.id}?receipt=${x.id}&amount=${encodeURIComponent(x.amount)}`)} style={{ flex: 1 }} /> : null}<Btn k="s" t="ارفض" onPress={() => setNo(true)} style={x.customer ? { width: 108 } : { flex: 1 }} /></> : undefined}>
      <Tap onPress={show} scale={0.99} accessibilityLabel="افتح الإيصال بالحجم الكامل" style={{ marginTop: 4, borderRadius: 20, overflow: 'hidden', backgroundColor: c.fld, minHeight: 220, alignItems: 'center', justifyContent: 'center' }}>
        {x.isPdf ? <View style={{ alignItems: 'center', gap: 8 }}><Icon n="file-text" s={44} c="brt" /><T f="b">الإيصال ملف PDF</T><T size={14} c="ink3">اضغط لفتحه</T></View>
          : <Image source={{ uri: `${API_URL}${path}`, headers: authHeader() }} accessibilityLabel="صورة الإيصال" style={{ width: '100%', height: 380 }} resizeMode="contain" />}
      </Tap>
      <Row icon="receipt-text" t={x.amount || 'المبلغ مش مكتوب'} s={[x.about, when(x.at)].filter(Boolean).join(' · ')} arrow={false} end={<Tag t={SLIP[x.status][0]} k={SLIP[x.status][1]} />} />
      <Row icon="user-round" t={x.customer?.nameAr || x.name} s={x.customer ? `ملف العميل${x.customer.owner ? ` · مع ${x.customer.owner}` : ''}` : x.phone} onPress={x.customer ? () => openFileOf(x.customer?.id || '', 'financial') : undefined} arrow={!!x.customer} />
      {!x.customer ? <Note icon="info">الإيصال مش مربوط بملف عميل. افتح طلبه من «طلبات الموقع» الأول.</Note> : null}
      {x.status === 'rejected' ? <Note icon="message-circle-warning">سبب الرفض: {x.reason}</Note> : null}
      {x.payment ? <Row icon="credit-card" k="ok" t="الدفعة المسجلة" s={x.payment.receiptNo} onPress={() => go(`/team/payment/${x.payment?.id}`)} /> : null}
      <F1 />
      <WhySheet open={no} onClose={() => setNo(false)} t="ارفض الإيصال" s="السبب بيظهر للعميل." yes="ارفض" busy={busy === 'no'} quick={['الصورة مش واضحة', 'المبلغ ما وصلش', 'إيصال متكرر']} onYes={async (reason) => { const r = await run('no', `/api/v2/transfer-receipts/${x.id}/reject`, { body: { reason }, ok: 'اترفض الإيصال ووصل العميل السبب', touch: ['/api/v2/transfer-receipts', '/api/v2/my-day', ...(x.customer ? fileTouch(x.customer.id) : [])] }); if (r) { setNo(false); router.back(); } return r; }} />
    </Page>
  );
}
