import { useState } from 'react';
import { View } from 'react-native';
import { Empty, Gap, Page, Q, Row, Seg, Tag, type SqKind } from '@/kit';
import { useQuery } from '@/lib/query';
import { DECIDED, SECTIONS, idOf, nameOf, openFileOf, useTeam, when } from '@/lib/team';
import { AccessCards } from '@/screens/team/approvals';
import { useWaiting } from '@/screens/team/waiting';

// Asking for a file that is with somebody else: what waits for me, and what I asked for
export default function Access() {
  const { can } = useTeam();
  const w = useWaiting();
  const decides = can('access_requests.approve');
  const [at, setAt] = useState(decides ? 'in' : 'out');
  const mine = useQuery<{ items: any[] }>('/api/v2/access-requests?box=outgoing', { fresh: 30 });
  return (
    <Page t="طلبات التصريح" home="/team/today" refresh={w.refresh}>
      {decides ? <Seg at={at} onPick={setAt} items={[{ k: 'in', t: 'مستنية ردي' }, { k: 'out', t: 'طلباتي' }]} /> : null}
      <Gap h={14} />
      {at === 'in' ? <AccessCards items={w.accessItems} /> : <Q q={mine}>{(d) => (d.items.length ? <View>{d.items.map((x) => { const [t, k] = DECIDED[x.status] || ['', '']; return <Row key={idOf(x)} icon="lock" k={k as SqKind} t={nameOf(x.customer)} s={`${(x.sections || []).map((s: string) => SECTIONS[s] || s).join('، ')} · ${when(x.createdAt)}`} end={<Tag t={t} k={k} />} arrow={false} onPress={x.status === 'approved' ? () => openFileOf(idOf(x.customer)) : undefined} />; })}</View> : <Empty icon="lock" t="لسه ما طلبتش تفتح ملف" s="لو عميل مع موظف تاني كلّمك، دوّر عليه برقمه واطلب فتح ملفه." top={24} />)}</Q>}
    </Page>
  );
}
