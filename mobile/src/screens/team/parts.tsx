// The pieces of the team's screens: the same system as the customers' side, on deep ink
import { useState, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Cl, Clock, F1, Ib, Icon, List, Mark, N, Rw, Sq, T, Tag, Tap, useTheme, type IconName, type SqKind, type TagKind } from '@/kit';
import { curName, firstName, initial, ltr, money, num, time } from '@/lib/format';
import { openFileOf, sums, STATUS, type Customer, type Goal, type LectureToday, type Sum } from '@/lib/team';
import { call, openUrl, waLink } from '../talk';

// A person without a photo: their first letter, coloured by where they stand
export function Ini({ n, k = '', s = 46 }: { n?: string | null; k?: TagKind | 'gd' | 'bg'; s?: number }) {
  const { c } = useTheme();
  const [bg, fg] = ({ '': [c.fld, c.brt], bg: [c.bg, c.brt], ok: [c.oks, c.ok], go: [c.gs, c.gk], bad: [c.bads, c.bad], br: [c.br, '#fff'], gd: ['#eac784', '#2c030a'], gb: ['#eac784', '#2c030a'] } as const)[k];
  return <View style={{ width: s, height: s, borderRadius: s > 56 ? 17 : 13, alignItems: 'center', justifyContent: 'center', backgroundColor: bg }}><T f="d" size={s * 0.4} lh={s * 0.62} c={fg} center>{initial(n)}</T></View>;
}

// ---------------------------------------------------------------- the dark head of a screen
export function InkHead({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const { top } = useSafeAreaInsets();
  return <View style={[{ paddingTop: top + 10, paddingHorizontal: 20, paddingBottom: 20, backgroundColor: c.ik }, style]}><Clock light />{children}</View>;
}
export const InkBox = ({ children, onPress, style, label }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; label?: string }) => {
  const { c } = useTheme();
  const st = [{ marginTop: 14, paddingVertical: 13, paddingHorizontal: 14, borderRadius: 17, backgroundColor: c.ik2 }, style];
  return onPress ? <Tap onPress={onPress} accessibilityLabel={label} scale={0.985} style={st}>{children}</Tap> : <View style={st}>{children}</View>;
};
// The heading of a tab: its name, and what can be done from it. A tab opened from a link, which is
// not in this person's own bar, gets its way back.
export function TabHead({ t, children, back, style }: { t: string; children?: ReactNode; back?: () => void; style?: StyleProp<ViewStyle> }) {
  const { top } = useSafeAreaInsets();
  return (
    <Rw g={4} style={[{ paddingTop: top + 6, paddingStart: back ? 10 : 20, paddingEnd: 14, minHeight: top + 58 }, style]}>
      {back ? <Ib n="chevron-right" s={26} label="رجوع" onPress={back} /> : null}
      <F1><T v="h1" lines={1} accessibilityRole="header">{t}</T></F1>{children}
    </Rw>
  );
}

// ---------------------------------------------------------------- figures
export function GoalBar({ g, light, size = 13 }: { g: { amount: number; collected: number; customers: number; reachedCustomers: number }; light?: boolean; size?: number }) {
  const [a, b] = g.amount ? [g.collected, g.amount] : [g.reachedCustomers, g.customers];
  return <Sq n={14} done={b ? Math.min(14, Math.round((a / b) * 14)) : 0} big light={light} now={false} size={size} />;
}
export const goalText = (g: Goal): [string, string] => (g.amount ? [num(g.collected), `${num(g.amount)} ${curName(g.currency)}`] : [num(g.reachedCustomers), `${num(g.customers)} عميل`]);
export const percent = (g: Goal) => Math.round(g.amount ? (g.collected / g.amount) * 100 : g.customers ? (g.reachedCustomers / g.customers) * 100 : 0);
export function GoalBox({ g, t, onPress }: { g: Goal; t: string; onPress?: () => void }) {
  const [a, b] = goalText(g);
  return (
    <InkBox onPress={onPress} label={`${t}: ${a} من ${b}`}>
      <Rw g={10} style={{ justifyContent: 'space-between', marginBottom: 9 }}><F1><T f="b" size={14.5} c="#fff" lines={1}>{t}</T></F1><T size={14.5} c="#fff"><T f="d" size={14.5} c="#fff">{a}</T> من {b}</T></Rw>
      <GoalBar g={g} light />
    </InkBox>
  );
}

export type Need = { n: string | number; t: string; onPress?: () => void; hot?: boolean };
export function NeedGrid({ items, top = 18, px = 20 }: { items: Need[]; top?: number; px?: number }) {
  const { c } = useTheme();
  if (!items.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: top, paddingHorizontal: px }}>
      {items.map((x) => (
        <Tap key={x.t} onPress={x.onPress} disabled={!x.onPress} accessibilityLabel={`${x.t}: ${x.n}`} style={{ flexGrow: 1, flexBasis: '46%', minHeight: 84, paddingVertical: 12, paddingHorizontal: 15, borderRadius: 18, backgroundColor: x.hot ? c.br : c.fld }}>
          <T f="d" size={String(x.n).length > 11 ? 18 : String(x.n).length > 9 ? 20 : 24} lh={38} c={x.hot ? '#fff' : 'ink'} lines={1} adjustsFontSizeToFit>{x.n}</T><T f="s" size={14} lh={20.5} c={x.hot ? '#ecd9cf' : 'ink2'}>{x.t}</T>
        </Tap>
      ))}
    </View>
  );
}
export function Two({ items, top = 12 }: { items: { t: string; n: string; s?: string; hot?: boolean; onPress?: () => void }[]; top?: number }) {
  const { c } = useTheme();
  return (
    <Rw g={10} style={{ marginTop: top, alignItems: 'stretch' }}>
      {items.map((x) => (
        <Tap key={x.t} disabled={!x.onPress} onPress={x.onPress} style={{ flex: 1, minWidth: 0, paddingVertical: 13, paddingHorizontal: 15, borderRadius: 18, backgroundColor: x.hot ? c.bads : c.fld }}>
          <T f="s" size={13.5} lh={20} c="ink3">{x.t}</T><T f="d" size={x.n.length > 12 ? 17 : 22} lh={x.n.length > 12 ? 29 : 35} c={x.hot ? 'bad' : 'ink'} lines={2}>{x.n}</T>{x.s ? <T f="s" size={13.5} lh={20} c="ink3">{x.s}</T> : null}
        </Tap>
      ))}
    </Rw>
  );
}
// One big figure on the brand's colour; more than one currency is written one under the other
export function Bal({ t, of, s, children }: { t: string; of: Sum[] | string; s?: string; children?: ReactNode }) {
  const { c } = useTheme();
  const l = typeof of === 'string' ? null : of.length ? of : [{ currency: 'SAR', amount: 0 }];
  return (
    <View style={{ marginTop: 4, padding: 20, borderRadius: 22, backgroundColor: c.br }}>
      <T size={14.5} c="#ecd9cf">{t}</T>
      {l ? l.map((x, i) => <T key={x.currency} f="d" size={i ? 21 : 34} lh={i ? 32 : 48} c="#fff">{ltr(num(x.amount))}<T f="b" size={15} c="#fff">{' '}{curName(x.currency)}</T></T>) : <T f="d" size={30} lh={46} c="#fff">{of as string}</T>}
      {s ? <T size={14.5} c="#ecd9cf">{s}</T> : null}{children}
    </View>
  );
}
export function Presence({ counts }: { counts: { in: number; left: number; not_in: number; leave: number; late: number } }) {
  const { c } = useTheme();
  const l: [number, string, string][] = [[counts.in + counts.left, 'حضروا', 'ok'], [counts.late, 'متأخرين', 'gk'], [counts.leave, 'إجازة', 'ink'], [counts.not_in, 'لسه', 'bad']];
  return (
    <View style={{ flexDirection: 'row', borderRadius: 18, backgroundColor: c.fld, paddingVertical: 13, paddingHorizontal: 4 }}>
      {l.map(([n, t, k], i) => <View key={t} style={{ flex: 1, alignItems: 'center', borderStartWidth: i ? 1 : 0, borderColor: c.fld2 }}><T f="d" size={22} lh={30} c={k} center>{num(n)}</T><T f="s" size={13} lh={19} c="ink3" center>{t}</T></View>)}
    </View>
  );
}
// One series, one colour; touching a column reads it
export function Columns({ items, unit }: { items: { t: string; long: string; v: number }[]; unit: string }) {
  const { c } = useTheme();
  const [at, set] = useState<number | null>(null);
  const i = at !== null && at < items.length ? at : items.length - 1;
  const max = Math.max(1, ...items.map((x) => x.v));
  if (!items.length) return null;
  return (
    <View style={{ marginBottom: 6 }}>
      <T f="s" c="ink2"><T f="d" size={22} lh={32}>{num(items[i].v)}</T> {unit} في {items[i].long}</T>
      <View style={{ flexDirection: 'row', gap: items.length > 10 ? 4 : 8, height: 150, marginTop: 10, borderBottomWidth: 1, borderColor: c.fld2 }}>
        {items.map((x, j) => (
          <Tap key={x.long} onPress={() => set(j)} scale={1} accessibilityLabel={`${x.long}: ${num(x.v)} ${unit}`} accessibilityState={{ selected: j === i }} style={{ flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' }}>
            <View style={{ width: '100%', maxWidth: 30, height: `${Math.max(x.v ? 2 : 0, (x.v / max) * 100)}%`, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: j === i ? c.br : c.soft }} />
          </Tap>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: items.length > 10 ? 4 : 8, marginTop: 5 }}>{items.map((x, j) => <View key={x.long} style={{ flex: 1 }}><T f={j === i ? 'b' : 's'} size={11.5} lh={18} c={j === i ? 'ink' : 'ink3'} center lines={1}>{items.length > 12 && j % 5 ? '' : x.t}</T></View>)}</View>
    </View>
  );
}
export function Bars({ items }: { items: { t: string; v: number; s: string; onPress?: () => void }[] }) {
  const { c } = useTheme();
  const max = Math.max(1, ...items.map((x) => x.v));
  return (
    <View>
      {items.map((x) => (
        <Tap key={x.t} disabled={!x.onPress} onPress={x.onPress} scale={0.99} accessibilityLabel={`${x.t}: ${x.s}`} style={{ paddingVertical: 9 }}>
          <Rw g={10} style={{ justifyContent: 'space-between' }}><F1><T f="b" lines={1}>{x.t}</T></F1><T f="b" size={14} c="ink2">{x.s}</T></Rw>
          <View style={{ height: 10, marginTop: 6, width: `${Math.max(1, (x.v / max) * 100)}%`, backgroundColor: c.br, borderTopEndRadius: 4, borderBottomEndRadius: 4 }} />
        </Tap>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- reaching a customer
export function Reach({ phone, onWa, bg = true }: { phone?: string | null; onWa?: () => void; bg?: boolean }) {
  const { c } = useTheme();
  if (!phone) return null;
  const st = { width: 46, height: 46, backgroundColor: bg ? c.bg : c.fld };
  return <><Ib glyph="wa" label="واتساب" c="ok" onPress={onWa || (() => openUrl(waLink(phone)))} style={st} /><Ib n="phone" s={21} label="اتصال" onPress={() => call(phone)} style={st} /></>;
}
// A piece of work: who, what, and what can be done about it
export function JobCard({ n, s, tag, k = '', line, onPress, children, style }: { n: string; s?: string; tag?: string; k?: TagKind; line?: ReactNode; onPress?: () => void; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <View style={[{ padding: 14, borderRadius: 20, backgroundColor: c.fld }, style]}>
      <Tap onPress={onPress} disabled={!onPress} scale={0.99} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Ini n={n} k={k || 'bg'} />
        <F1><T v="h3" lines={1}>{n}</T>{s ? <T size={13.5} lh={20.5} c="ink3" lines={1}>{s}</T> : null}</F1>
        {tag ? <Tag t={tag} k={k} style={k ? null : { backgroundColor: c.bg }} /> : null}
      </Tap>
      {line ? <View style={{ marginTop: 10 }}>{typeof line === 'string' ? <T f="s" lh={25.5}>{line}</T> : line}</View> : null}
      {children ? <Rw g={8} style={{ marginTop: 12 }}>{children}</Rw> : null}
    </View>
  );
}
export const JobBtn = ({ t, k = 's', icon, onPress, loading, disabled }: { t: string; k?: 'p' | 's' | 'r'; icon?: IconName; onPress?: () => void; loading?: boolean; disabled?: boolean }) => {
  const { c } = useTheme();
  return <Btn t={t} k={k} sm icon={icon} onPress={onPress} loading={loading} disabled={disabled} style={[{ flex: 1, minHeight: 46, paddingHorizontal: 10 }, k === 's' ? { backgroundColor: c.bg } : null]} />;
};
export function CustomerRow({ x, s, onPress }: { x: Pick<Customer, 'id' | 'name' | 'status' | 'customerNo'> & { contact?: { phone?: string } }; s?: string; onPress?: () => void }) {
  const [t, k] = STATUS[x.status] || STATUS.lead;
  return (
    <Rw g={10} style={{ minHeight: 68, paddingVertical: 8 }}>
      <Tap onPress={onPress || (() => openFileOf(x.id))} scale={0.985} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Ini n={x.name} k={k} /><F1><T f="b" size={15.5} lh={24} lines={1}>{x.name}</T><T size={13.5} lh={21} c="ink3" lines={1}>{s || ltr(x.customerNo)}</T></F1>
      </Tap>
      <Tag t={t} k={k} />{x.contact?.phone ? <Ib n="phone" s={21} label={`اتصال بـ ${firstName(x.name)}`} onPress={() => call(x.contact?.phone)} /> : null}
    </Rw>
  );
}
export function LectureRow({ l, onPress }: { l: LectureToday; onPress?: () => void }) {
  const [h, p] = time(l.startsAt).split(' ');
  return (
    <Tap onPress={onPress} disabled={!onPress} scale={0.985} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 8 }}>
      <View style={{ width: 52 }}><T f="d" size={16} lh={22} center>{h}</T><T f="s" size={13} lh={18} c="ink3" center>{p}</T></View>
      <F1><T f="b" size={15.5} lh={24} lines={1}>{l.titleAr}</T><T size={13.5} lh={21} c="ink3" lines={1}>{l.program?.ar || ''}</T></F1>
      {l.hasLink ? <Tag k="ok" t="الرابط جاهز" /> : <Tag k="bad" t="من غير رابط" />}
    </Tap>
  );
}

// ---------------------------------------------------------------- what happened, in order
export type LogItem = { key: string; icon: IconName; t: string; s: string };
export function Log({ items }: { items: LogItem[] }) {
  const { c } = useTheme();
  return (
    <View>
      {items.map((x, i) => (
        <View key={x.key} style={{ flexDirection: 'row', gap: 13, paddingBottom: 18 }}>
          {i < items.length - 1 ? <View style={{ position: 'absolute', start: 16, top: 34, bottom: 0, width: 2, backgroundColor: c.line }} /> : null}
          <View style={{ width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: c.fld }}><Icon n={x.icon} s={18} c="brt" /></View>
          <F1><T f="b" lh={24}>{x.t}</T><T size={13.5} lh={21} c="ink3">{x.s}</T></F1>
        </View>
      ))}
    </View>
  );
}
// What it is now, and what it is asked to become
export function Diff({ a, b, label }: { a: string; b: string; label?: string }) {
  const { c } = useTheme();
  const box = (t: string, v: string) => <F1 style={{ paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12, backgroundColor: c.bg }}><T f="s" size={13} lh={19} c="ink3">{t}</T><T f="b" size={14} lh={21}>{v || 'فاضي'}</T></F1>;
  return <Cl g={4} style={{ marginTop: 8 }}>{label ? <T f="b" size={13.5} c="ink2">{label}</T> : null}<Rw g={10} style={{ alignItems: 'stretch' }}>{box('الحالي', a)}<View style={{ justifyContent: 'center' }}><Icon n="arrow-left" s={18} c="ink3" /></View>{box('الجديد', b)}</Rw></Cl>;
}
export function Line({ icon, t, s, end, onPress }: { icon: IconName; t: ReactNode; s?: string; end?: ReactNode; onPress?: () => void }) {
  const { c } = useTheme();
  return (
    <Tap onPress={onPress} disabled={!onPress} scale={0.99} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 15, borderRadius: 17, backgroundColor: c.gs }}>
      <Icon n={icon} s={22} c="gk" /><F1>{typeof t === 'string' ? <T f="b" lh={23}>{t}</T> : t}{s ? <T size={14} lh={21} c="ink2">{s}</T> : null}</F1>{end}
    </Tap>
  );
}
export const Amounts = ({ l, size = 15, c }: { l?: Sum[] | null; size?: number; c?: string }) => <Cl style={{ alignItems: 'flex-end' }}>{(l || []).map((x) => <T key={x.currency} f="ds" size={size} lh={size * 1.5} c={c || 'ink'}>{money(x.amount, x.currency)}</T>)}</Cl>;
export const H = ({ t, top = 24, end }: { t: string; top?: number; end?: ReactNode }) => <Rw g={10} style={{ marginTop: top, marginBottom: 4, minHeight: 30, justifyContent: 'space-between' }}><T v="h2" style={{ flexShrink: 1 }} accessibilityRole="header">{t}</T>{end}</Rw>;
// The person's card at the top of «حسابي» and of an employee's file
export function IdCard({ n, s, no, onPress }: { n: string; s: string; no?: string; onPress?: () => void }) {
  const { c } = useTheme();
  return (
    <Tap onPress={onPress} disabled={!onPress} scale={0.99} style={{ marginTop: 4, padding: 18, borderRadius: 22, backgroundColor: c.ik }}>
      <Rw g={14}><Ini n={n} k="gd" s={60} /><F1><T f="d" size={19} lh={28} c="#fff" lines={2}>{n}</T><T size={14} lh={21} c="#d9c4b8" lines={2}>{s}</T></F1></Rw>
      <Rw style={{ justifyContent: 'space-between', marginTop: 18 }}><N size={16} c="#fff">{no || ''}</N><Mark s={40} /></Rw>
    </Tap>
  );
}
export const Lines = List;
export { sums };
export type { SqKind };
