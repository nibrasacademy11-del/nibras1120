import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Empty, Gap, Page, Q, Row, Seg, Tag } from '@/kit';
import { useQuery } from '@/lib/query';
import { go, when } from '@/lib/team';
import { SLIP, type Slip } from './receipt/[id]';

export default function Receipts() {
  const { customer } = useLocalSearchParams<{ customer?: string }>();
  const [at, setAt] = useState(customer ? 'all' : 'waiting');
  const q = useQuery<{ items: Slip[] }>(`/api/v2/transfer-receipts?state=${at}&limit=100${customer ? `&customer=${customer}` : ''}`, { fresh: 20 });
  return (
    <Page t="إيصالات التحويل" home="/team/today" refresh={q}>
      <Seg at={at} onPick={setAt} items={[{ k: 'waiting', t: 'مستنية' }, { k: 'all', t: 'الكل' }]} /><Gap h={6} />
      <Q q={q}>{(d) => (d.items.length ? d.items.map((x) => <Row key={x.id} icon="receipt-text" k={SLIP[x.status][1]} t={x.customer?.nameAr || x.name} s={[x.amount, x.about, when(x.at)].filter(Boolean).join(' · ')} end={<Tag t={SLIP[x.status][0]} k={SLIP[x.status][1]} />} arrow={false} onPress={() => go(`/team/receipt/${x.id}`)} />) : <Empty icon="receipt-text" t={at === 'waiting' ? 'مفيش إيصالات مستنية' : 'لسه مفيش إيصالات'} s="لما عميل يبعت إيصال تحويل هيوصلك تنبيه ويظهر هنا." />)}</Q>
    </Page>
  );
}
