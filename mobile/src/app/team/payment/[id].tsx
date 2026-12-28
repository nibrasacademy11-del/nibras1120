// One payment: whose, how much, where it went; the management confirms or refuses what an employee recorded
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Btn, Page, Q, Row, Tag, toast } from '@/kit';
import { errorText } from '@/lib/api';
import { curName, date, ltr, money } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { share } from '@/lib/share';
import { METHODS, fileTouch, nameOf, openFileOf, useRun, useTeam } from '@/lib/team';
import { PAID } from '@/screens/team/file-money';
import { Bal } from '@/screens/team/parts';
import { WhySheet } from '@/screens/team/sheets';

export default function PaymentPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { can } = useTeam();
  const q = useQuery<{ item: any; refunds: any[]; verifyUrl: string }>(`/api/v2/payments/${id}`);
  const { busy, run } = useRun();
  const [no, setNo] = useState(false);
  const p = q.data?.item;
  const touch = p ? [...fileTouch(p.customer?._id), '/api/v2/payments', '/api/v2/finance', '/api/v2/insights'] : [];
  const decides = p?.status === 'pending' && can('payments.update', 'all');
  const yes = async () => { if (await run('ok', `/api/v2/payments/${id}/confirm`, { body: { __v: p.__v, decision: 'confirm' }, ok: 'اتأكدت الدفعة ووصل العميل إيصال', touch })) router.back(); };
  return (
    <Page t="الدفعة" home="/team/finance" refresh={q} foot={decides ? <><Btn t="أكّد الدفعة" icon="check" onPress={yes} loading={busy === 'ok'} style={{ flex: 1 }} /><Btn k="s" t="ارفض" onPress={() => setNo(true)} style={{ width: 108 }} /></> : p?.status === 'confirmed' ? <Btn k="s" icon="share-2" t="ابعت الإيصال" onPress={() => share(`إيصال ${p.receiptNo} من أكاديمية نبراس بمبلغ ${money(p.amount, p.currency)}\n${q.data?.verifyUrl}`).catch((e) => toast(errorText(e, 'ar'), true))} style={{ flex: 1 }} /> : undefined}>
      <Q q={q}>{() => { const [w, k] = PAID[p.status] || ['', '']; return (
        <>
          <Bal t={`إيصال ${ltr(p.receiptNo)}`} of={[{ currency: p.currency, amount: p.amount }]} s={date(p.paidAt)} />
          <Row icon={p.status === 'confirmed' ? 'circle-check' : 'clock'} k={k} t={w} s={p.confirmedBy ? `أكّدها ${nameOf(p.confirmedBy)}` : p.voidReason || undefined} arrow={false} end={<Tag t={METHODS[p.method] || ''} />} />
          <Row icon="user-round" t={nameOf(p.customer)} s={ltr(p.customer?.customerNo || '')} onPress={() => openFileOf(p.customer._id, 'financial')} />
          {p.charge ? <Row icon="receipt-text" t={p.charge.description} s="المستحق" arrow={false} /> : null}
          <Row icon="landmark" t={nameOf(p.account)} s={`دخلت على حساب بـ${curName(p.currency)}`} arrow={false} />
          {p.reference ? <Row icon="tag" t={ltr(p.reference)} s="رقم العملية" arrow={false} /> : null}
          <Row icon="users-round" t={p.recordedBy ? nameOf(p.recordedBy) : 'الدفع الإلكتروني'} s={`سجّلها ${date(p.createdAt)}${p.collectedBy ? `، والتحصيل باسم ${nameOf(p.collectedBy)}` : ''}`} arrow={false} />
          {p.note ? <Row icon="pencil" t={p.note} s="ملاحظة" lines={4} arrow={false} /> : null}
        </>
      ); }}</Q>
      <WhySheet open={no} onClose={() => setNo(false)} t="ارفض الدفعة" s="السبب بيوصل للموظف اللي سجّلها." yes="ارفض" busy={busy === 'no'} onYes={async (reason) => { const r = await run('no', `/api/v2/payments/${id}/confirm`, { body: { __v: p.__v, decision: 'reject', reason }, ok: 'اترفضت الدفعة', touch }); if (r) { setNo(false); router.back(); } return r; }} />
    </Page>
  );
}
