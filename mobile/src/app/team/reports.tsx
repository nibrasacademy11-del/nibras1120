// The CRM's reports as Excel files, for the dates that are chosen
import { useState } from 'react';
import { View } from 'react-native';
import { Btn, DateField, Empty, Fields, Page, Q, Row, Rw, Select, Sheet, toast, type IconName } from '@/kit';
import { errorText } from '@/lib/api';
import { addDays, todayKey } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { openFile } from '@/lib/share';
import { monthNow, monthText, useStaff } from '@/lib/team';
import { Lab } from '@/screens/bits';
import { moveMonth } from '@/screens/team/month';
import { Chips } from '@/screens/team/sheets';

type Report = { id: string; group: string; titleAr: string; filters: { key: string; type: string }[]; canExport: boolean };
const GROUPS: [string, string, IconName][] = [['crm', 'العملاء والمتابعة', 'contact'], ['learning', 'التعليم والشهادات', 'graduation-cap'], ['finance', 'المالية والعمولات', 'credit-card'], ['hr', 'الموظفين والحضور', 'users-round'], ['admin', 'النظام', 'shield-check']];
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export default function Reports() {
  const q = useQuery<{ items: Report[] }>('/api/v2/reports', { fresh: 600 });
  const [x, setX] = useState<Report | null>(null);
  return (
    <Page t="التقارير" home="/team/admin">
      <Q q={q}>{(d) => <>{GROUPS.map(([g, t, icon], i) => { const l = d.items.filter((y) => y.group === g && y.canExport); return l.length ? <View key={g}><Lab t={t} first={!i} />{l.map((y) => <Row key={y.id} icon={icon} t={y.titleAr} onPress={() => setX(y)} />)}</View> : null; })}{d.items.some((y) => y.canExport) ? null : <Empty icon="chart-column" t="مفيش تقارير متاحة لحسابك" />}</>}</Q>
      {x ? <Get key={x.id} x={x} onClose={() => setX(null)} /> : null}
    </Page>
  );
}
function Get({ x, onClose }: { x: Report; onClose: () => void }) {
  const has = (k: string) => x.filters.some((f) => f.key === k);
  const today = todayKey(), month = monthNow();
  const staff = useStaff(has('owner'));
  const [f, set] = useState({ span: 'month', from: `${month}-01`, to: today, period: month, owner: '' });
  const [busy, setBusy] = useState(false);
  const span = (k: string) => { const last = moveMonth(month, -1); set({ ...f, span: k, ...(k === 'month' ? { from: `${month}-01`, to: today } : k === 'last' ? { from: `${last}-01`, to: addDays(`${month}-01`, -1) } : k === 'year' ? { from: `${month.slice(0, 4)}-01-01`, to: today } : {}) }); };
  const get = async () => {
    const p = new URLSearchParams({ lang: 'ar' });
    if (has('from') && f.span !== 'all') { p.set('from', f.from); p.set('to', f.to); }
    if (has('period')) p.set('period', f.period);
    if (f.owner) p.set('owner', f.owner);
    setBusy(true);
    try { await openFile(`/api/v2/reports/${x.id}/xlsx?${p}`, `${x.titleAr}.xlsx`, XLSX); onClose(); } catch (e) { toast(errorText(e, 'ar'), true); }
    setBusy(false);
  };
  return (
    <Sheet open onClose={onClose} t={x.titleAr} s="ملف Excel تفتحه أو تبعته" full foot={<Btn t="نزّل التقرير" icon="download" onPress={get} loading={busy} style={{ flex: 1 }} />}>
      <Fields>
        {has('from') ? <Chips at={f.span} onPick={span} items={[['month', 'الشهر ده'], ['last', 'الشهر اللي فات'], ['year', 'السنة دي'], ['pick', 'فترة تانية'], ['all', 'من الأول']]} /> : null}
        {has('from') && f.span === 'pick' ? <Rw g={12}><View style={{ flex: 1 }}><DateField label="من" value={f.from} max={today} onChange={(from) => set({ ...f, from })} /></View><View style={{ flex: 1 }}><DateField label="إلى" value={f.to} min={f.from} onChange={(to) => set({ ...f, to })} /></View></Rw> : null}
        {has('period') ? <Select label="الشهر" title="الشهر" value={f.period} onChange={(period) => set({ ...f, period })} items={Array.from({ length: 12 }, (_, i) => moveMonth(month, -i)).map((k) => ({ k, t: monthText(k, true) }))} /> : null}
        {has('owner') ? <Select label="الموظف" title="الموظف" value={f.owner} onChange={(owner) => set({ ...f, owner })} items={[{ k: '', t: 'الكل' }, ...(staff.data?.items || []).map((y) => ({ k: y.id, t: y.name }))]} /> : null}
      </Fields>
    </Sheet>
  );
}
