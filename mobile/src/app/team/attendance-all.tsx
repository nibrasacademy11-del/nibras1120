import { useState } from 'react';
import { Empty, Page, Q, Row, T } from '@/kit';
import { num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { monthNow } from '@/lib/team';
import { MonthPick } from '@/screens/team/month';
import { Ini } from '@/screens/team/parts';
import { hours, type MyMonth } from '@/screens/team/punch';

export default function AttendanceAll() {
  const [m, setM] = useState(monthNow());
  const q = useQuery<{ items: { user: string; name: string; team: string; summary: MyMonth['summary'] }[] }>(`/api/v2/attendance/month?month=${m}`, { fresh: 60 });
  return (
    <Page t="حضور الشهر" home="/team/people" refresh={q}>
      <MonthPick m={m} onPick={setM} />
      <Q q={q}>{(d) => (d.items.length ? d.items.map((x) => { const s = x.summary, r = s.workingDays ? Math.round((s.present / s.workingDays) * 100) : 0; return <Row key={x.user} lead={<Ini n={x.name} k={r >= 90 ? 'ok' : r >= 70 ? 'go' : 'bad'} />} t={x.name} s={[`حضر ${num(s.present)} من ${num(s.workingDays)}`, s.absent ? `غاب ${num(s.absent)}` : '', s.lateMinutes ? `تأخير ${hours(s.lateMinutes)}` : ''].filter(Boolean).join(' · ')} slines={2} arrow={false} end={<T f="d">{num(r)}%</T>} />; }) : <Empty icon="clock" t="مفيش حضور متسجّل" />)}</Q>
    </Page>
  );
}
