// The team's bell: new customers, money and work, each kind on its own when needed
import { useState } from 'react';
import { View } from 'react-native';
import { Body, Chip, Hs, Ib } from '@/kit';
import { go } from '@/lib/team';
import { AlertsList, ReadAll } from '@/screens/alerts-list';
import { TabHead } from '@/screens/team/parts';
import { useTabBack } from '@/screens/team/tabs';
import { useStaffAlerts } from '@/screens/team/waiting';

const KINDS: readonly (readonly [string, string, RegExp])[] = [
  ['fresh', 'عملاء جداد', /^customer_assigned|^new_account|^transferred|^website_/], ['money', 'فلوس', /^payment|^transfer_receipt|^finance|^commission|^payroll|^certificate_(unpaid|no_charge)/],
  ['work', 'المهام', /^task|^follow_up|^complaint|^profile_request|^module|^enrollment|^certificate/], ['team', 'الفريق', /^team|^leave|^attendance|^access|^review|^invitation|^group/],
];
export default function Alerts() {
  const back = useTabBack('alerts');
  const q = useStaffAlerts();
  const [at, setAt] = useState('');
  const re = KINDS.find(([k]) => k === at)?.[2];
  const shown = re && q.data ? { ...q, data: { ...q.data, items: q.data.items.filter((a) => re.test(a.type)) } } : q;
  return (
    <Body refresh={q}>
      <TabHead t="التنبيهات" back={back}><Ib n="settings" label="إعدادات التنبيهات" onPress={() => go('/team/alert-settings')} /><ReadAll q={q} staff /></TabHead>
      <Hs g={8} style={{ paddingTop: 10, paddingBottom: 4 }}><Chip t="الكل" on={!at} onPress={() => setAt('')} />{KINDS.map(([k, t]) => <Chip key={k} t={t} on={at === k} onPress={() => setAt(at === k ? '' : k)} />)}</Hs>
      <View style={{ paddingHorizontal: 20 }}><AlertsList q={shown} staff /></View>
    </Body>
  );
}
