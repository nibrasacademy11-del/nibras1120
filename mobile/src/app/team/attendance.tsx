// The person's own month, day by day
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Page, Q, Rw, T, Tap, useTheme } from '@/kit';
import { date, dayKey, ltr, num, time, todayKey } from '@/lib/format';
import { go, monthNow, useTeam } from '@/lib/team';
import { MonthPick } from '@/screens/team/month';
import { Bal, Two } from '@/screens/team/parts';
import { hours, useMyMonth, type AttDay } from '@/screens/team/punch';

const WORD: Record<string, string> = { present: 'حضور', late: 'تأخير', absent: 'غياب', leave: 'إجازة', holiday: 'عطلة', weekend: 'إجازة أسبوعية', off: 'إجازة أسبوعية', extra: 'يوم زيادة', upcoming: '', future: '' };
export default function MyAttendance() {
  const { c } = useTheme();
  const { can } = useTeam();
  const [m, setM] = useState(monthNow());
  const q = useMyMonth(m);
  const [at, setAt] = useState<AttDay | null>(null);
  const today = todayKey();
  const paint = (d: AttDay): [string, string] => (d.date > today ? ['transparent', c.ink3] : d.status === 'absent' ? (d.date === today ? [c.fld, c.ink] : [c.bads, c.bad]) : d.lateMinutes > 0 ? [c.gs, c.gk] : d.checkIn ? [c.oks, c.ok] : d.status === 'leave' ? [c.fld2, c.ink] : [c.fld, c.ink3]);
  return (
    <Page t="حضوري" home="/team/me" refresh={q}>
      <MonthPick m={m} onPick={(x) => { setM(x); setAt(null); }} />
      <Q q={q}>{(d) => { const s = d.summary, first = new Date(`${d.days[0]?.date || `${m}-01`}T12:00:00`).getDay(); return (
        <>
          <Two top={4} items={[{ t: 'أيام الحضور', n: num(s.present), s: `من ${num(s.workingDays)} يوم` }, { t: 'التأخير', n: num(s.lateMinutes), s: 'دقيقة في الشهر', hot: s.lateMinutes > 0 }]} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 18 }}>
            {['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'].map((x) => <View key={x} style={{ width: '14.28%', paddingBottom: 6 }}><T size={13.5} f="b" c="ink3" center>{x}</T></View>)}
            {Array.from({ length: first }, (_, i) => <View key={`e${i}`} style={{ width: '14.28%' }} />)}
            {d.days.map((x) => { const [bg, fg] = paint(x); return <View key={x.date} style={{ width: '14.28%', padding: 2.5 }}><Tap onPress={() => setAt(x)} accessibilityLabel={`${date(x.date)} ${WORD[x.status] || ''}`} style={{ aspectRatio: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, borderWidth: at?.date === x.date || x.date === today ? 2 : 0, borderColor: at?.date === x.date ? c.br : c.gold }}><T f="b" size={15} lh={22} c={fg}>{num(Number(x.date.slice(8)))}</T></Tap></View>; })}
          </View>
          <Rw g={16} style={{ marginTop: 10, justifyContent: 'center' }}>{([['حضور', c.ok], ['تأخير', c.gold], ['غياب', c.bad]] as const).map(([t, k]) => <Rw key={t} g={6}><View style={{ width: 11, height: 11, backgroundColor: k }} /><T size={13.5} c="ink2">{t}</T></Rw>)}</Rw>
          {at ? <Bal t={date(at.date)} of={at.checkIn ? `${time(at.checkIn)}${at.checkOut ? ` – ${time(at.checkOut)}` : ''}` : at.date > today ? 'لسه' : WORD[at.status] || 'مفيش تسجيل'} s={[at.lateMinutes ? `تأخير ${num(at.lateMinutes)} دقيقة` : '', at.workedMinutes ? `شغل ${hours(at.workedMinutes)}` : '', at.checkIn && !at.checkOut && at.date !== dayKey(new Date()) ? 'من غير انصراف' : ''].filter(Boolean).join(' · ') || undefined} /> : <T c="ink3" center style={{ marginTop: 14 }}>اضغط على أي يوم تشوف تفاصيله.</T>}
          {d.shift ? <T size={14} c="ink3" center style={{ marginTop: 14 }}>مواعيدك من {ltr(d.shift.start)} لـ {ltr(d.shift.end)}</T> : null}
          {can('leaves.create') ? <Btn k="s" t="اطلب إجازة أو استئذان" onPress={() => go('/team/leave')} style={{ marginTop: 16 }} /> : null}
        </>
      ); }}</Q>
    </Page>
  );
}
