import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Body, Tabs } from '@/kit';
import { touch, useQuery } from '@/lib/query';
import { useDay, useTeam } from '@/lib/team';
import { DataCards } from '@/screens/team/approvals';
import { CertsReady, Complaints, ELIGIBLE, WebOrders } from '@/screens/team/desk';
import { TabHead } from '@/screens/team/parts';
import { useTabBack } from '@/screens/team/tabs';
import { useWaiting } from '@/screens/team/waiting';

export default function Desk() {
  const { can } = useTeam();
  const p = useLocalSearchParams<{ at?: string }>();
  const back = useTabBack('desk');
  const day = useDay();
  const w = useWaiting();
  const certs = useQuery<{ items: any[] }>(can('certificates.create') ? ELIGIBLE : null, { fresh: 60 });
  const items = [
    ...(can('customers.view', 'all') ? [{ k: 'web', t: 'الموقع', n: day.data?.desk?.webOrders }] : []), ...(can('complaints.view') ? [{ k: 'complaints', t: 'الشكاوى', n: day.data?.desk?.complaints }] : []),
    ...(can('profile_requests.view', 'all') ? [{ k: 'data', t: 'البيانات', n: w.n.data }] : []), ...(can('certificates.create') ? [{ k: 'certs', t: 'الشهادات', n: certs.data?.items.length }] : []),
  ];
  const [tab, setTab] = useState<{ from?: string; k: string }>({ from: p.at, k: p.at || 'web' });
  const at = tab.from === p.at ? tab.k : p.at || 'web';
  return (
    <Body refresh={{ refreshing: day.refreshing, refresh: () => { touch('/api/v2/web-orders', '/api/v2/complaints', '/api/v2/profile-requests', '/api/v2/certificates'); day.refresh(); } }}>
      <TabHead t="الطلبات" back={back} />
      <Tabs at={at} onPick={(k) => setTab({ from: p.at, k })} items={items} />
      <View style={{ paddingHorizontal: 20, paddingTop: 16 }}>{at === 'complaints' ? <Complaints /> : at === 'data' ? <DataCards items={w.dataItems} /> : at === 'certs' ? <CertsReady /> : <WebOrders />}</View>
    </Body>
  );
}
