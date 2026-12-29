import { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { Page, Row, T, Toggle } from '@/kit';
import { allowed, askAgain, syncDevice } from '@/lib/alerts';
import { readJson, writeJson } from '@/lib/kv';
import { useOff } from '@/lib/saved';
import { useTeam } from '@/lib/team';
import { Lab } from '@/screens/bits';

// What rings on this phone. Everything still shows in the list of alerts.
const KINDS = {
  fresh: ['customer_assigned', 'new_customer', 'customer_moved', 'customer_deleted', 'new_account', 'transferred', 'website_order', 'website_message'],
  talk: ['complaint', 'rating', 'customer_note', 'group_message', 'group_report', 'profile_request'],
  money: ['transfer_receipt', 'payment_recorded', 'online_payment', 'online_payment_review', 'charge_added', 'expense', 'commission_approved', 'advance', 'payment_overdue', 'payment_rejected', 'finance_approval', 'finance_decision', 'commission_paid', 'certificate_unpaid', 'certificate_no_charge'],
  tasks: ['task_assigned', 'task_done', 'enrolled', 'certificate_issued', 'follow_up_due', 'module_review', 'module_decision', 'enrollment_assigned', 'enrollment_program_changed'],
  team: ['leave', 'employee', 'attendance', 'access_request', 'access_decision', 'team', 'team.join_request', 'team.member_added', 'team.moved', 'team.manager', 'team.welcome', 'team.join_rejected', 'invitation.accepted', 'invitation.declined', 'invitation.expired', 'invitation.rejected', 'review.submitted', 'payroll.published'],
} as const;
export default function AlertSettings() {
  const { leads, big } = useTeam();
  const [off, setOff] = useOff();
  const [quiet, setQuiet] = useState(() => readJson('quiet', false));
  const [may, setMay] = useState<'yes' | 'no' | 'ask'>('yes');
  useEffect(() => { if (Platform.OS !== 'web') allowed().then(setMay); }, []);
  const allow = async () => { if (may === 'ask') setMay((await askAgain()) ? 'yes' : 'no'); else Linking.openSettings(); };
  const kind = (k: keyof typeof KINDS) => { const l: readonly string[] = KINDS[k]; return { on: !l.some((x) => off.includes(x)), onChange: (on: boolean) => { setOff(on ? off.filter((x) => !l.includes(x)) : [...new Set([...off, ...l])]); syncDevice(); } }; };
  return (
    <Page t="إعدادات التنبيهات" home="/team/alerts">
      {may === 'yes' ? null : <Row icon="bell-off" k="bad" t="التنبيهات مقفولة على الموبايل ده" s="اضغط عشان تشغلها" onPress={allow} />}
      <Toggle icon="user-round-plus" t="عميل جديد" s="من لينك، أو الموقع، أو اتنقل لموظف" {...kind('fresh')} />
      <Toggle icon="message-circle-warning" t="رسائل وشكاوى العملاء" s="أول ما العميل يكتب" {...kind('talk')} />
      <Toggle icon="receipt-text" t="الفلوس" s="إيصال، دفعة، قسط متأخر" {...kind('money')} />
      <Toggle icon="list-checks" t="المهام والمتابعات" s="مهمة جديدة، وميعاد متابعة" {...kind('tasks')} />
      <Toggle icon="users-round" t="الفريق" s={leads || big ? 'طلبات، إجازات، تصاريح' : 'إجازاتك، وتصاريحك، وتقييمك'} {...kind('team')} />
      <Lab t="وقت الراحة" />
      <Toggle icon="moon" t="من غير صوت بعد الدوام" s="من 6:00 مساءً لـ 9:00 صباحاً" on={quiet} onChange={(on) => { setQuiet(on); writeJson('quiet', on); syncDevice(); }} />
      <T v="sm" c="ink3" style={{ paddingTop: 14 }}>كل التنبيهات بتفضل في القايمة حتى لو قافل صوتها.</T>
    </Page>
  );
}
