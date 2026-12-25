import { useDeferredValue, useState } from 'react';
import { Empty, Find, Gap, Page, Q, Row, Seg } from '@/kit';
import { date } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { METHODS, go, nameOf } from '@/lib/team';
import { PAID } from '@/screens/team/file-money';
import { Amounts } from '@/screens/team/parts';

export default function Payments() {
  const [s, setS] = useState('');
  const [at, setAt] = useState('');
  const text = useDeferredValue(s.trim());
  const q = useQuery<{ items: any[]; total: number }>(`/api/v2/payments?limit=60${at ? `&status=${at}` : ''}${text ? `&q=${encodeURIComponent(text)}` : ''}`, { fresh: 20 });
  return (
    <Page t="المدفوعات" home="/team/finance" refresh={q}>
      <Find value={s} onChange={setS} placeholder="رقم الإيصال أو العملية" /><Gap h={12} />
      <Seg at={at} onPick={setAt} items={[{ k: '', t: 'الكل' }, { k: 'pending', t: 'مستنية' }, { k: 'confirmed', t: 'اتأكدت' }]} /><Gap h={6} />
      <Q q={q}>{(d) => (d.items.length ? d.items.map((x) => <Row key={x._id} icon="credit-card" k={PAID[x.status]?.[1] || ''} t={nameOf(x.customer)} s={[METHODS[x.method], date(x.paidAt), x.status === 'confirmed' ? '' : PAID[x.status]?.[0]].filter(Boolean).join(' · ')} arrow={false} end={<Amounts l={[{ currency: x.currency, amount: x.amount }]} />} onPress={() => go(`/team/payment/${x._id}`)} />) : <Empty icon="credit-card" t="مفيش مدفوعات هنا" />)}</Q>
    </Page>
  );
}
