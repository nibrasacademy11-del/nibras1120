// The programmes a customer is enrolled in, how far each one is, and the groups they study with
import { View } from 'react-native';
import { Btn, F1, Fail, Icon, Loading, Rw, Sq, T, Tag, Tap, Void, useTheme } from '@/kit';
import { date, ltr, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { ENROLLED, MODULE, go, nameOf, useTeam, type Customer } from '@/lib/team';

export const DONE = ['approved', 'completed', 'certificate_issued'];
export function FilePrograms({ x }: { x: Customer }) {
  const { c } = useTheme();
  const { can } = useTeam();
  const q = useQuery<{ items: any[] }>(`/api/v2/customers/${x.id}/enrollments`, { fresh: 20 });
  const g = useQuery<{ items: any[] }>(`/api/v2/customers/${x.id}/groups`, { fresh: 60 });
  const may = can('enrollments.create') && x.permissions.canEdit;
  if (!q.data) return q.error ? <Fail e={q.error} retry={q.reload} /> : <Loading h={220} />;
  if (!q.data.items.length) return <Void icon="graduation-cap" t="لسه مش مسجّل في برنامج" s="أول ما تسجّله هتلاقي المحاور والحضور والشهادات هنا.">{may ? <Btn sm t="سجّله في برنامج" onPress={() => go(`/team/enroll/${x.id}`)} /> : null}</Void>;
  return (
    <View>
      {q.data.items.map((e) => {
        const [w, k] = ENROLLED[e.status] || ['', ''], done = e.modules.filter((m: any) => DONE.includes(m.status)).length, at = g.data?.items.find((y) => y.cohort?._id === e.cohort?._id);
        return (
          <View key={e._id} style={{ marginBottom: 22 }}>
            <Tap onPress={() => go(`/team/enrollment/${e._id}`)} scale={0.99} style={{ padding: 16, borderRadius: 20, backgroundColor: c.fld }}>
              <Rw g={12}><View style={{ width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.br }}><Icon n="graduation-cap" s={27} c="#eac784" /></View><F1><T v="h3" lines={2}>{e.programTitleAr}</T><T size={13.5} lh={21} c="ink3" lines={2}>{[nameOf(e.cohort) || (e.waitingSince ? 'مستني مجموعة تفتح' : 'من غير مجموعة'), ltr(e.enrollmentNo)].join(' · ')}</T></F1><Tag t={w} k={k} /></Rw>
              {e.modules.length ? <Rw g={12} style={{ marginTop: 14 }}><F1><Sq n={e.modules.length} done={done} big max={26} /></F1><T f="d" size={14}>{ltr(`${num(done)}/${num(e.modules.length)}`)}</T></Rw> : null}
              {at?.held ? <T size={14} c="ink2" style={{ marginTop: 8 }}>حضر {num(at.attended)} من {num(at.held)} محاضرات ({num(at.rate)}%)</T> : null}
            </Tap>
            {e.modules.length > 1 ? e.modules.map((m: any) => { const [t, kk] = MODULE[m.status] || ['', '']; return <Rw key={m.module} g={10} style={{ minHeight: 48 }}><F1><T f="s">{m.titleAr}</T></F1><Tag t={t} k={kk} /></Rw>; }) : null}
            <T size={13.5} c="ink3">اتسجّل {date(e.enrolledAt)}{e.owner?.name ? ` مع ${e.owner.name}` : ''}</T>
          </View>
        );
      })}
      {may ? <Btn k="s" icon="plus" t="سجّله في برنامج تاني" onPress={() => go(`/team/enroll/${x.id}`)} /> : null}
    </View>
  );
}
