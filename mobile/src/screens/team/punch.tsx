// Today's attendance in one line: when they came in, and the camera for the code at the door
import { Btn, F1, Icon, Rw, T } from '@/kit';
import { count, num, time, todayKey } from '@/lib/format';
import { useNow } from '@/lib/now';
import { useQuery } from '@/lib/query';
import { go, monthNow, useTeam } from '@/lib/team';
import { InkBox } from './parts';

export type AttDay = { date: string; status: string; lateMinutes: number; earlyLeaveMinutes: number; workedMinutes: number; checkIn: string | null; checkOut: string | null };
export type MyMonth = { shift: { name: string; start: string; end: string } | null; days: AttDay[]; summary: { workingDays: number; present: number; late: number; absent: number; leave: number; lateMinutes: number; workedMinutes: number } };
export const useMyMonth = (month = monthNow()) => { const { can } = useTeam(); return useQuery<MyMonth>(can('attendance.view') ? `/api/v2/attendance/me?month=${month}` : null, { fresh: 60 }); };
export const hours = (m: number) => { const h = Math.floor(m / 60), r = Math.round(m % 60); return [h ? count(h, ['ساعة', 'ساعتين', 'ساعات', 'ساعة']) : '', r || !h ? `${num(r)} دقيقة` : ''].filter(Boolean).join(' و'); };

export function Punch() {
  const { can } = useTeam();
  const q = useMyMonth();
  const now = useNow();
  if (!can('attendance.create')) return null;
  const d = q.data?.days.find((x) => x.date === todayKey());
  const inn = d?.checkIn, out = d?.checkOut;
  return (
    <InkBox onPress={() => go(out ? '/team/attendance' : '/team/scan')} label={out ? 'حضوري' : inn ? 'سجّل الانصراف' : 'سجّل الحضور'}>
      <Rw g={12}>
        <Icon n="clock" s={22} c="#eac784" />
        <F1>
          <T f="b" size={15} lh={22} c="#fff">{out ? `انصرافك ${time(out)}` : inn ? `دخولك ${time(inn)}` : 'لسه ما سجّلتش حضورك'}</T>
          <T size={13.5} lh={20} c="#d9c4b8">{out ? `يومك ${hours(d?.workedMinutes)}` : inn ? `شغّال من ${hours(Math.max(0, (now - new Date(inn).getTime()) / 6e4))}` : 'امسح الرمز على شاشة الأكاديمية'}</T>
        </F1>
        {out ? null : <Btn sm k="g" t={inn ? 'انصراف' : 'حضور'} onPress={() => go('/team/scan')} />}
      </Rw>
    </InkBox>
  );
}
