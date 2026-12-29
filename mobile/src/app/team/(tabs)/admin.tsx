// Everything the management opens now and then, in four groups
import { Redirect } from 'expo-router';
import { View } from 'react-native';
import { Body, Row, Tap, type IconName } from '@/kit';
import { count, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { go, sums, useTeam } from '@/lib/team';
import { Lab } from '@/screens/bits';
import { COMPLAINTS, ELIGIBLE, ORDERS } from '@/screens/team/desk';
import { Ini, TabHead } from '@/screens/team/parts';
import { useTabBack } from '@/screens/team/tabs';
import type { Today } from '../finance';

export default function Admin() {
  const { me, owner, big } = useTeam();
  const back = useTabBack('admin');
  const orders = useQuery<{ waiting: number }>(ORDERS, { fresh: 60 });
  const talks = useQuery<{ items: { status: string }[] }>(COMPLAINTS, { fresh: 60 });
  const fin = useQuery<Today>('/api/v2/finance/today', { fresh: 60 });
  const certs = useQuery<{ items: { unpaid: any; noCharge: boolean }[] }>(ELIGIBLE, { fresh: 120 });
  const programs = useQuery<{ total: number }>('/api/v2/programs?limit=300', { fresh: 600 });
  const open = (talks.data?.items || []).filter((x) => x.status === 'open' || x.status === 'in_progress').length;
  const ready = (certs.data?.items || []).filter((x) => !x.unpaid?.length && !x.noCharge).length;
  const groups: [string, [IconName, string, string, string][]][] = [
    ['الحسابات', [['credit-card', 'الحسابات', 'اليوم، والخزائن، والمدفوعات', '/team/finance'], ['clock', 'المستحقات على العملاء', fin.data?.overdue.customers ? `${sums(fin.data.overdue.amounts)} متأخرات` : 'مفيش متأخرات', '/team/receivables'], ['receipt-text', 'المصروفات', fin.data?.expensesMonth.length ? `${sums(fin.data.expensesMonth)} الشهر ده` : '', '/team/expenses']]],
    ['العملاء', [['globe', 'طلبات الموقع', orders.data?.waiting ? `${num(orders.data.waiting)} مستنية` : 'مفيش طلبات مستنية', '/team/orders'], ['megaphone', 'الإعلانات', 'كل إعلان جاب كام عميل', '/team/ads'], ['send', 'إرسال إشعار', 'خصم أو خبر للعملاء أو الفريق', '/team/send-alert'], ['message-circle-warning', 'الشكاوى', open ? `${num(open)} مفتوحة` : 'مفيش شكاوى مفتوحة', '/team/complaints'], ['file-text', 'الإفادات وعروض الأسعار', '', '/team/quote'], ['git-compare', 'الملفات المكررة', '', '/team/duplicates']]],
    ['التعليم', [['graduation-cap', 'البرامج والمحاضرات', programs.data ? count(programs.data.total, ['برنامج واحد', 'برنامجين', 'برامج', 'برنامج']) : '', '/team/programs'], ['clipboard-check', 'مراجعة المحاور', '', '/team/modules'], ['award', 'الشهادات', ready ? `${num(ready)} جاهزة للإصدار` : '', '/team/certificates']]],
    ['النظام', [['target', 'الأهداف الشهرية', '', '/team/goals'], ['shield-check', 'حسابات الدخول والمناصب', owner ? 'كل المناصب' : 'كل المناصب ما عدا رئيس المجلس', '/team/users'], ['list', 'سجل العمليات', 'مين عمل إيه وامتى', '/team/audit'], ['chart-column', 'التقارير', 'ملفات PDF', '/team/reports'], ['settings', 'حالة السيستم', '', '/team/system']]],
  ];
  if (!big) return <Redirect href="/team/today" />;
  return (
    <Body refresh={{ refreshing: fin.refreshing, refresh: () => { fin.refresh(); orders.refresh(); talks.refresh(); } }}>
      <TabHead t="الإدارة" back={back}><Tap onPress={() => go('/team/me')} accessibilityLabel="حسابي"><Ini n={me?.user.name} k="gd" s={44} /></Tap></TabHead>
      <View style={{ paddingHorizontal: 20 }}>{groups.map(([t, l], i) => <View key={t}><Lab t={t} first={!i} />{l.map(([icon, x, s, to]) => <Row key={to} icon={icon} t={x} s={s || undefined} onPress={() => go(to)} />)}</View>)}</View>
    </Body>
  );
}
