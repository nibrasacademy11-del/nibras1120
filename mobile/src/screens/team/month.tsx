import { Ib, Rw, T } from '@/kit';
import { monthNow, monthText } from '@/lib/team';

export const moveMonth = (m: string, by: number) => { const [y, n] = m.split('-').map(Number); const d = new Date(Date.UTC(y, n - 1 + by, 1)); return d.toISOString().slice(0, 7); };
export function MonthPick({ m, onPick, ahead }: { m: string; onPick: (m: string) => void; ahead?: number }) {
  const last = moveMonth(monthNow(), ahead || 0);
  return <Rw style={{ justifyContent: 'space-between', marginBottom: 8 }}><Ib n="chevron-right" kind="f" label="الشهر اللي قبله" onPress={() => onPick(moveMonth(m, -1))} /><T v="h3">{monthText(m, true)}</T><Ib n="chevron-left" kind="f" label="الشهر اللي بعده" onPress={() => { if (m < last) onPick(moveMonth(m, 1)); }} c={m < last ? undefined : 'ink3'} /></Rw>;
}
