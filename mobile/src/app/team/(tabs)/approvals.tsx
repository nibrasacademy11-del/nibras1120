import { Redirect, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Body, Tabs } from '@/kit';
import { useTeam } from '@/lib/team';
import { AccessCards, DataCards, LeaveCards, Money } from '@/screens/team/approvals';
import { TabHead } from '@/screens/team/parts';
import { useTabBack } from '@/screens/team/tabs';
import { useWaiting } from '@/screens/team/waiting';

export default function Approvals() {
  const p = useLocalSearchParams<{ at?: string }>();
  const { can } = useTeam();
  const back = useTabBack('approvals');
  const w = useWaiting();
  const items = [...(can('payments.create') || w.money ? [{ k: 'money', t: 'فلوس', n: w.cash }] : []), ...(can('leaves.approve', 'team') ? [{ k: 'leaves', t: 'إجازات', n: w.n.leaves }] : []), ...(can('access_requests.approve') ? [{ k: 'access', t: 'تصاريح', n: w.n.access }] : []), ...(can('profile_requests.view', 'all') ? [{ k: 'data', t: 'بيانات', n: w.n.data }] : [])];
  const [tab, setTab] = useState<{ from?: string; k: string }>({ from: p.at, k: p.at || '' });
  const want = (tab.from === p.at ? tab.k : p.at) || '', at = items.some((x) => x.k === want) ? want : items[0]?.k;
  if (!at) return <Redirect href="/team/today" />;
  return (
    <Body refresh={w.refresh}>
      <TabHead t="الموافقات" back={back} />
      <Tabs at={at} onPick={(k) => setTab({ from: p.at, k })} items={items} />
      <View style={{ paddingHorizontal: 20, paddingTop: at === 'money' ? 8 : 16 }}>{at === 'leaves' ? <LeaveCards items={w.leaveItems} /> : at === 'access' ? <AccessCards items={w.accessItems} /> : at === 'data' ? <DataCards items={w.dataItems} /> : <Money w={w} />}</View>
    </Body>
  );
}
