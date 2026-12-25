import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Fields, Icon, Page, Q, Rw, Select, Sheet, T, Tap, toast } from '@/kit';
import { count, curName, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { monthNow, monthText, useRun, type Goal } from '@/lib/team';
import { AmountBox } from '@/screens/team/amount';
import { Num, amountOf, useCurrencies } from '@/screens/team/file-money';
import { MonthPick, moveMonth } from '@/screens/team/month';
import { GoalBar, H, percent } from '@/screens/team/parts';

export default function Goals() {
  const [m, setM] = useState(monthNow());
  const q = useQuery<{ month: string; teams: Goal[]; people: Goal[] }>(`/api/v2/targets?month=${m}`, { fresh: 20 });
  const { busy, run } = useRun();
  const cur = useCurrencies();
  const [at, setAt] = useState<{ g: Goal; team: boolean } | null>(null);
  const [f, set] = useState({ amount: '', customers: '', currency: 'SAR' });
  const touch = ['/api/v2/targets', '/api/v2/my-day'];
  const past = m < monthNow();
  const open = (g: Goal, team: boolean) => { set({ amount: g.amount ? String(g.amount) : '', customers: g.customers ? String(g.customers) : '', currency: g.currency || 'SAR' }); setAt({ g, team }); };
  const save = async () => { if (await run('save', '/api/v2/targets', { method: 'PUT', body: { month: m, [at?.team ? 'team' : 'user']: at?.g.id, amount: amountOf(f.amount), customers: Math.round(amountOf(f.customers)), currency: f.currency }, ok: 'اتحفظ الهدف', touch })) setAt(null); };
  const copy = async () => { const r = await run<{ copied: number }>('copy', '/api/v2/targets/copy', { body: { month: m }, touch }); if (r) toast(r.copied ? 'اتنسخت أهداف الشهر اللي فات' : 'مفيش أهداف جديدة تتنسخ', !r.copied); };
  const row = (g: Goal, team: boolean) => (
    <Tap key={g.id} onPress={past ? undefined : () => open(g, team)} disabled={past} scale={0.985} accessibilityLabel={`هدف ${g.name}`} style={{ paddingVertical: 12 }}>
      <Rw g={8} style={{ justifyContent: 'space-between' }}><T f="b" lines={1} style={{ flexShrink: 1 }}>{g.name}</T><Rw g={6}>{g.amount || g.customers ? <T f="b" size={15}>{g.amount ? `${num(g.amount)} ${curName(g.currency)}` : count(g.customers, ['عميل واحد', 'عميلين', 'عملاء', 'عميل'])}</T> : <T f="b" size={14.5} c="brt">{past ? 'من غير هدف' : 'حدّد الهدف'}</T>}{past ? null : <Icon n="pencil" s={16} c="ink3" />}</Rw></Rw>
      {g.amount || g.customers ? <View style={{ marginTop: 8 }}><GoalBar g={g} /></View> : null}
      <T size={13.5} lh={21} c="ink3">لحد دلوقتي {num(g.collected)} {curName(g.currency)} و{count(g.reachedCustomers, ['عميل واحد', 'عميلين', 'عملاء', 'عميل'])}{g.amount || g.customers ? ` · ${num(percent(g))}%` : ''}</T>
    </Tap>
  );
  return (
    <Page t="الأهداف الشهرية" home="/team/admin" refresh={q}>
      <MonthPick m={m} onPick={setM} ahead={2} />
      <Q q={q}>{(d) => (<><H t="الفرق" top={8} />{d.teams.length ? d.teams.map((g) => row(g, true)) : <T c="ink3">لسه مفيش فرق.</T>}<H t="الموظفين" />{d.people.map((g) => row(g, false))}{past ? null : <Btn k="s" icon="copy" t={`انسخ أهداف ${monthText(moveMonth(m, -1))}`} onPress={copy} loading={busy === 'copy'} style={{ marginTop: 16 }} />}</>)}</Q>
      <Sheet open={!!at} onClose={() => setAt(null)} t={`هدف ${monthText(m)}`} s={at?.g.name} full foot={<Btn t="احفظ الهدف" onPress={save} loading={busy === 'save'} style={{ flex: 1 }} />}>
        <Fields><AmountBox label="مبلغ التحصيل" value={f.amount} onChange={(amount) => set({ ...f, amount })} cur={f.currency} /><Select label="العملة" title="العملة" value={f.currency} onChange={(currency) => set({ ...f, currency })} items={cur} /><Num label="عدد العملاء الجداد" hint="اختياري. لو الاتنين فاضيين الهدف بيتشال" value={f.customers} onChange={(customers) => set({ ...f, customers })} /></Fields>
      </Sheet>
    </Page>
  );
}
