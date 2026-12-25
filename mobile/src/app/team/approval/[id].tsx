// A discount, a refund or a cancellation that somebody asked for
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Btn, Empty, Gap, Note, Page, Q, Row, Tag } from '@/kit';
import { ltr } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { APPROVAL, DECIDED, nameOf, openFileOf, useRun, useTeam, when } from '@/lib/team';
import { Bal } from '@/screens/team/parts';
import { WhySheet } from '@/screens/team/sheets';

const DONE: Record<string, string> = { discount: 'اتوافق على الخصم', refund: 'اتوافق على الاسترداد', void_payment: 'اتلغت الدفعة', void_expense: 'اتلغى المصروف' };
export default function ApprovalPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { can } = useTeam();
  const q = useQuery<{ items: any[] }>('/api/v2/approvals');
  const { busy, run } = useRun();
  const [no, setNo] = useState(false);
  const x = q.data?.items.find((y) => y._id === id);
  const touch = ['/api/v2/approvals', '/api/v2/customers', '/api/v2/finance', '/api/v2/insights', '/api/v2/payments', '/api/v2/expenses'];
  const decides = x?.status === 'pending' && can('payments.approve', 'all');
  const yes = async () => { if (await run('ok', `/api/v2/approvals/${id}/decide`, { body: { __v: x.__v, decision: 'approve' }, ok: DONE[x.type] || 'اتوافق على الطلب', touch })) router.back(); };
  return (
    <Page t={x ? `طلب ${APPROVAL[x.type]?.[0] || ''}` : 'الطلب'} home="/team/approvals" foot={decides ? <><Btn t="وافق" icon="check" onPress={yes} loading={busy === 'ok'} style={{ flex: 1 }} /><Btn k="s" t="ارفض" onPress={() => setNo(true)} style={{ flex: 1 }} /></> : undefined}>
      <Q q={q}>{() => (!x ? <Empty icon="badge-check" t="الطلب مش موجود" s="ممكن يكون اتقرر قبل كده." /> : (
        <>
          <Bal t={APPROVAL[x.type]?.[0] || 'المبلغ'} of={[{ currency: x.currency, amount: x.amount }]} s={x.target?.no ? `على ${ltr(x.target.no)}` : undefined} />
          <Gap h={8} />
          {x.customer ? <Row icon="user-round" t={nameOf(x.customer)} s={ltr(x.customer.customerNo)} onPress={() => openFileOf(x.customer._id, 'financial')} /> : null}
          <Row icon="users-round" t={`الطلب من ${nameOf(x.requestedBy)}`} s={when(x.createdAt)} arrow={false} />
          {x.reason ? <><Gap h={8} /><Note icon="info">السبب: {x.reason}</Note></> : null}
          {x.status !== 'pending' ? <Row icon="circle-check" k={x.status === 'approved' ? 'ok' : 'bad'} t={DECIDED[x.status]?.[0] || ''} s={[nameOf(x.decidedBy), x.decisionNote].filter(Boolean).join(' · ')} arrow={false} end={<Tag t={x.decidedAt ? when(x.decidedAt) : ''} />} /> : null}
        </>
      ))}</Q>
      <WhySheet open={no} onClose={() => setNo(false)} t="ارفض الطلب" s="السبب بيوصل لصاحب الطلب." yes="ارفض" busy={busy === 'no'} onYes={async (note) => { const r = await run('no', `/api/v2/approvals/${id}/decide`, { body: { __v: x.__v, decision: 'reject', note }, ok: 'اترفض الطلب ووصله السبب', touch }); if (r) { setNo(false); router.back(); } return r; }} />
    </Page>
  );
}
