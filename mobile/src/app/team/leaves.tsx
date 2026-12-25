import { useState } from 'react';
import { View } from 'react-native';
import { Empty, Gap, Page, Q, Row, Seg, Tag } from '@/kit';
import { useQuery } from '@/lib/query';
import { DECIDED, nameOf, useTeam } from '@/lib/team';
import { LeaveCards, leaveText } from '@/screens/team/approvals';
import { MyLeaves } from '@/screens/team/my-leaves';
import { useWaiting } from '@/screens/team/waiting';

// An alert about leave leads here: to the requests that wait for this person, or to their own
export default function Leaves() {
  const { can } = useTeam();
  const w = useWaiting();
  const decides = can('leaves.approve', 'team');
  const [at, setAt] = useState('wait');
  const all = useQuery<{ items: any[] }>(decides && at === 'all' ? '/api/v2/leaves?box=team' : null, { fresh: 30 });
  if (!decides) return <Page t="إجازاتي" home="/team/me"><MyLeaves /></Page>;
  return (
    <Page t="الإجازات" home="/team/people" refresh={w.refresh}>
      <Seg at={at} onPick={setAt} items={[{ k: 'wait', t: 'مستنية' }, { k: 'all', t: 'الكل' }]} /><Gap h={14} />
      {at === 'wait' ? <LeaveCards items={w.leaveItems} /> : <Q q={all}>{(d) => (d.items.length ? <View>{d.items.map((x) => { const [t, k] = DECIDED[x.status] || ['', '']; return <Row key={x._id} icon="calendar-days" t={nameOf(x.user)} s={leaveText(x)} arrow={false} end={<Tag t={t} k={k} />} />; })}</View> : <Empty icon="calendar-days" t="لسه مفيش إجازات" />)}</Q>}
    </Page>
  );
}
