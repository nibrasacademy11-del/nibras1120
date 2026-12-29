// The person's own page: their link, their attendance, their money, and the settings
import { View } from 'react-native';
import { Body, Btn, F1, GOLDB, Icon, Row, Rw, T, Tap } from '@/kit';
import { num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { go, roleName, useRun, useTeam } from '@/lib/team';
import { IdCard, JobBtn, JobCard, TabHead } from '@/screens/team/parts';
import { Punch } from '@/screens/team/punch';
import { useTabBack } from '@/screens/team/tabs';
import { useSignOut } from '@/screens/security';

export type Referral = { code: string; url: string; formUrl: string; total: number; month: number; recent: { _id: string; customerNo: string; nameAr: string; status: string; createdAt: string; stillMine: boolean }[] };
export default function Me() {
  const { me, role, leads, can } = useTeam();
  const back = useTabBack('me');
  const emp = useQuery<{ item: any }>('/api/v2/me/employee', { fresh: 300 });
  const ref = useQuery<Referral>('/api/v2/me/referral', { fresh: 120 });
  const joins = useQuery<{ items: any[] }>('/api/v2/me/team-join-requests', { fresh: 60 });
  const { busy, run } = useRun();
  const out = useSignOut();
  const e = emp.data?.item;
  const answer = (x: any, yes: boolean) => run(x._id, `/api/v2/me/team-join-requests/${x._id}/${yes ? 'accept' : 'reject'}`, { ok: yes ? 'انضميت للفريق' : 'اترفض الطلب', touch: ['/api/v2/me', '/api/v2/my-team', '/api/v2/my-day'] });
  return (
    <Body refresh={{ refreshing: emp.refreshing, refresh: () => { emp.refresh(); ref.refresh(); joins.refresh(); } }}>
      <TabHead t="حسابي" back={back} />
      <View style={{ paddingHorizontal: 20 }}>
        <IdCard n={me?.user.name || ''} s={[roleName(role), e?.team?.nameAr].filter(Boolean).join(' · ')} no={e?.employeeNo} />
        {(joins.data?.items || []).map((x) => <JobCard key={x._id} n={x.team?.nameAr || 'فريق جديد'} k="go" s="طلب انضمام لفريق" line={x.note || `${x.invitedBy?.name || 'قائد الفريق'} عايزك تنضم لفريقه.`} style={{ marginTop: 14 }}><JobBtn k="p" t="انضم" loading={busy === x._id} onPress={() => answer(x, true)} /><JobBtn t="مش دلوقتي" onPress={() => answer(x, false)} /></JobCard>)}
        <Punch />
        <Tap onPress={() => go('/team/link')} scale={0.985} style={{ marginTop: 12, minHeight: 72, padding: 15, borderRadius: 18, ...GOLDB }}>
          <Rw g={13}><Icon n="user-round-plus" s={26} c="#3a0712" /><F1><T f="b" c="#3a0712">لينكي الخاص</T><T size={13.5} lh={21} c="#6b4713">{ref.data ? `${num(ref.data.month)} سجّلوا منه الشهر ده، و${num(ref.data.total)} من الأول` : 'أي حد يسجّل منه يتسجّل باسمك'}</T></F1><Icon n="chevron-left" s={21} c="#3a0712" /></Rw>
        </Tap>
        <View style={{ marginTop: 8 }}>
          {can('attendance.view') ? <Row icon="calendar-days" t="حضوري" onPress={() => go('/team/attendance')} /> : null}
          {can('leaves.create') ? <Row icon="calendar-heart" t="إجازاتي" onPress={() => go('/team/leave')} /> : null}
          {can('commissions.view') || can('payroll.view') ? <Row icon="credit-card" t="مستحقاتي" s="العمولات وقسائم المرتب" onPress={() => go('/team/pay')} /> : null}
          {can('reviews.view') ? <Row icon="star" t="تقييمي" onPress={() => go('/team/performance')} /> : null}
          <Row icon="target" t="هدف الشهر" onPress={() => go('/team/goal')} />
          <Row icon="list-checks" t="المهام" onPress={() => go('/team/tasks')} />
          {leads ? <Row icon="receipt-text" t="لينكات الدفع" s="اللي مستني الدفع، واللي اتدفع" onPress={() => go('/team/pay-links')} /> : null}
          <Row icon="lock" t="طلبات التصريح" onPress={() => go('/team/access')} />
          <Row icon="bell" t="إعدادات التنبيهات" onPress={() => go('/team/alert-settings')} />
          <Row icon="settings" t="الإعدادات والأمان" onPress={() => go('/team/settings')} />
        </View>
        <Btn k="l" icon="log-out" t="تسجيل الخروج" onPress={out} style={{ marginTop: 14 }} />
      </View>
    </Body>
  );
}
