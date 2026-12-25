// One month's sheet: read it, correct a bonus or a deduction, then approve it
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Btn, Field, Fields, Page, Q, Row, Rw, Sheet, T, ask } from '@/kit';
import { curCode, money, num } from '@/lib/format';
import { useQuery } from '@/lib/query';
import { monthText, useRun, useTeam } from '@/lib/team';
import { Num, amountOf } from '@/screens/team/file-money';
import { Amounts, Bal, Ini } from '@/screens/team/parts';
import { hours } from '@/screens/team/punch';
import { netOf } from '../payroll';

type PayLine = { user: string; name: string; jobTitle: string; teamName: string; currency: string; basic: number; commission: number; bonus: number; bonusNote: string; deduction: number; deductionNote: string; advanceDeduction: number; net: number; attendance: { workingDays: number; present: number; absent: number; lateMinutes: number }; otherCommissions: { currency: string; amount: number }[] };
export function PayLines({ x }: { x: PayLine }) {
  const l: [string, number][] = [['الأساسي', x.basic], ['العمولة', x.commission], [`مكافأة${x.bonusNote ? `: ${x.bonusNote}` : ''}`, x.bonus], ['سلفة', -x.advanceDeduction], [`خصم${x.deductionNote ? `: ${x.deductionNote}` : ''}`, -x.deduction]];
  return <>{l.filter(([, n]) => n).map(([t, n]) => <Rw key={t} g={10} style={{ justifyContent: 'space-between', minHeight: 40 }}><T c="ink2" style={{ flexShrink: 1 }}>{t}</T><T f="b" c={n < 0 ? 'bad' : 'ink'}>{n < 0 ? '- ' : ''}{money(Math.abs(n), x.currency)}</T></Rw>)}<Rw style={{ justifyContent: 'space-between', minHeight: 48 }}><T f="d">الصافي</T><T f="d" size={18}>{money(x.net, x.currency)}</T></Rw>{(x.otherCommissions || []).map((o) => <T key={o.currency} size={14} c="ink3">عمولة بعملة تانية: {money(o.amount, o.currency)}</T>)}</>;
}
export default function PayrollRun() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { can } = useTeam();
  const q = useQuery<{ item: { _id: string; __v: number; month: string; status: string; lines: PayLine[]; totals: any } }>(`/api/v2/payroll/runs/${id}`, { fresh: 10 });
  const { busy, run } = useRun();
  const [at, setAt] = useState<PayLine | null>(null);
  const r = q.data?.item, draft = r?.status === 'draft';
  const touch = ['/api/v2/payroll', '/api/v2/commissions'];
  const approve = async () => { if (await ask({ t: `تعتمد كشف ${monthText(r?.month || '')}؟`, s: 'قسيمة كل موظف هتظهر له، والعمولات اللي في الكشف تتسجّل مصروفة. الكشف ما بيتعدّلش بعد الاعتماد.', yes: 'اعتمد الكشف' })) run('ok', `/api/v2/payroll/runs/${id}/approve`, { body: { __v: r?.__v }, ok: 'اتعتمد الكشف ووصلت القسائم', touch }); };
  return (
    <Page t={r ? `كشف ${monthText(r.month)}` : 'كشف المرتبات'} home="/team/payroll" refresh={q} foot={draft && r?.lines.length && can('payroll.approve', 'all') ? <><Btn t="اعتمد الكشف" onPress={approve} loading={busy === 'ok'} style={{ flex: 1 }} /><Btn k="s" icon="refresh-cw" t="حدّث الأرقام" onPress={() => run('new', `/api/v2/payroll/runs/${id}/refresh`, { ok: 'اتحدثت الأرقام', touch })} loading={busy === 'new'} style={{ flex: 1 }} /></> : undefined}>
      <Q q={q}>{({ item }) => (
        <>
          <Bal t={draft ? 'الصافي · مسودة' : 'الصافي · معتمد'} of={netOf(item.totals)} />
          {item.lines.map((x) => <Row key={x.user} lead={<Ini n={x.name} k={x.net < 0 ? 'bad' : ''} />} t={x.name} s={[`أساسي ${num(x.basic)}`, x.commission ? `عمولة ${num(x.commission)}` : '', x.bonus ? `مكافأة ${num(x.bonus)}` : '', x.deduction + x.advanceDeduction ? `خصم ${num(x.deduction + x.advanceDeduction)}` : ''].filter(Boolean).join(' + ')} slines={2} end={<Amounts l={[{ currency: x.currency, amount: x.net }]} />} arrow={false} onPress={() => setAt(x)} />)}
          {!item.lines.length ? <T c="ink3" style={{ marginTop: 14 }}>مفيش مرتبات محددة لسه. حدّد مرتب كل موظف من الـ CRM على الكمبيوتر، وبعدها حدّث الكشف.</T> : null}
        </>
      )}</Q>
      {at ? <LineSheet key={at.user} x={at} run={id} edit={!!draft && can('payroll.update', 'all')} v={r?.__v || 0} onClose={() => setAt(null)} /> : null}
    </Page>
  );
}
function LineSheet({ x, run: id, edit, v, onClose }: { x: PayLine; run: string; edit: boolean; v: number; onClose: () => void }) {
  const { busy, run } = useRun();
  const [f, set] = useState({ bonus: x.bonus ? String(x.bonus) : '', bonusNote: x.bonusNote || '', deduction: x.deduction ? String(x.deduction) : '', deductionNote: x.deductionNote || '' });
  const save = async () => { if (await run('line', `/api/v2/payroll/runs/${id}/lines/${x.user}`, { method: 'PUT', body: { __v: v, bonus: amountOf(f.bonus), bonusNote: f.bonusNote.trim(), deduction: amountOf(f.deduction), deductionNote: f.deductionNote.trim() }, ok: 'اتحفظ التعديل', touch: ['/api/v2/payroll'] })) onClose(); };
  const a = x.attendance;
  return (
    <Sheet open onClose={onClose} t={x.name} s={[x.jobTitle, x.teamName].filter(Boolean).join(' · ')} full foot={edit ? <Btn t="حفظ" onPress={save} loading={busy === 'line'} style={{ flex: 1 }} /> : undefined}>
      <PayLines x={x} />
      <T size={14} c="ink3" style={{ marginVertical: 8 }}>حضر {num(a.present)} من {num(a.workingDays)}{a.absent ? `، وغاب ${num(a.absent)}` : ''}{a.lateMinutes ? `، وتأخير ${hours(a.lateMinutes)}` : ''}</T>
      {edit ? <Fields><Num label="مكافأة" value={f.bonus} onChange={(bonus) => set({ ...f, bonus })} cur={curCode(x.currency)} /><Field label="سبب المكافأة" value={f.bonusNote} onChange={(bonusNote) => set({ ...f, bonusNote })} /><Num label="خصم" value={f.deduction} onChange={(deduction) => set({ ...f, deduction })} cur={curCode(x.currency)} /><Field label="سبب الخصم" value={f.deductionNote} onChange={(deductionNote) => set({ ...f, deductionNote })} /></Fields> : null}
    </Sheet>
  );
}
