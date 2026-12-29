// The building blocks every screen uses. Sizes, weights and colours are the approved design's.
// Positions are written as start/end (never left/right), so one screen serves Arabic and English.
import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Children, useState, isValidElement, type ReactNode } from 'react';
import {
  ActivityIndicator, Platform, Pressable, ScrollView, Switch as RNSwitch, Text, View,
  type PressableProps, type StyleProp, type TextProps, type TextStyle, type ViewProps, type ViewStyle,
} from 'react-native';
import { curName, ltr, num } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { Glyph, Icon, type IconName } from './brand';
import { F, GOLDB, WINEB, surf, useTheme, type ColorKey } from './theme';

export const WEB = Platform.OS === 'web';
// Text starts at the reading side by itself on a phone; the web build has to be told
export const useAlign = (): 'right' | 'left' | undefined => { const { rtl } = useI18n(); return WEB ? (rtl ? 'right' : 'left') : undefined; };
export const useColor = () => { const { c } = useTheme(); return (k?: string) => (k ? (c[k as ColorKey] ?? k) : undefined); };

// ---------------------------------------------------------------- text
type V = 'h1' | 'h2' | 'h3' | 'body' | 'sm' | 'xs';
const TYPE: Record<V, readonly [string, number, number]> = {
  h1: [F.d, 26, 37], h2: [F.d, 19, 29], h3: [F.ds, 16, 26], body: [F.r, 15, 25.5], sm: [F.r, 13.5, 22.5], xs: [F.r, 13, 20.5],
};
export type TProps = Omit<TextProps, 'style'> & { v?: V; c?: string; f?: keyof typeof F; size?: number; lh?: number; lines?: number; center?: boolean; style?: StyleProp<TextStyle> };
// A line that opens with a code or a phone (ltr) still reads from the right in Arabic
const lead = (x: ReactNode): boolean => (typeof x === 'string' ? x.startsWith('\u2066') : Array.isArray(x) ? lead(x[0]) : false);
export function T({ v = 'body', c = 'ink', f, size, lh, lines, center, style, children, ...p }: TProps) {
  const col = useColor(), textAlign = useAlign();
  const { rtl } = useI18n();
  const [face, s, l] = TYPE[v];
  return (
    <Text
      numberOfLines={lines}
      maxFontSizeMultiplier={1.3}
      style={[{ fontFamily: f ? F[f] : face, fontSize: size ?? s, lineHeight: lh ?? (size ? Math.round(size * (l / s) * 10) / 10 : l), color: col(c), textAlign: center ? 'center' : textAlign }, WEB ? null : { includeFontPadding: false }, style]}
      {...p}
    >{rtl && lead(children) ? <>{'\u200f'}{children}</> : children}</Text>
  );
}
// Numbers, codes and phones: their own typeface and their own direction
export function N({ children, size = 15, c = 'ink', f = 'ds', style, ...p }: Omit<TProps, 'children'> & { children?: string | number | null }) {
  return <T size={size} lh={p.lh ?? Math.round(size * 1.45)} c={c} f={f} style={style} {...p}>{ltr(children)}</T>;
}
export function Price({ n, cur = 'SAR', size = 16, c = 'ink', style }: { n: number; cur?: string | null; size?: number; c?: string; style?: StyleProp<TextStyle> }) {
  const { lang } = useI18n();
  return (
    <T f="d" size={size} lh={Math.round(size * 1.45)} c={c} style={style}>
      {ltr(num(n))}<T f="s" size={Math.max(13, size * 0.62)} c={c}>{' '}{curName(cur, lang)}</T>
    </T>
  );
}

// ---------------------------------------------------------------- layout
type Bx = ViewProps & { g?: number; px?: number; f?: number };
export function Rw({ g, px, f, style, ...p }: Bx) { return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: g, paddingHorizontal: px, flex: f, minWidth: f ? 0 : undefined }, style]} {...p} />; }
export function Cl({ g, px, f, style, ...p }: Bx) { return <View style={[{ gap: g, paddingHorizontal: px, flex: f, minWidth: f ? 0 : undefined }, style]} {...p} />; }
export const F1 = ({ style, ...p }: ViewProps) => <View style={[{ flex: 1, minWidth: 0 }, style]} {...p} />;
export const Gap = ({ h = 12 }: { h?: number }) => <View style={{ height: h }} />;

export function Tap({ style, scale = 0.975, children, ...p }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; scale?: number; children?: ReactNode }) {
  return (
    <Pressable accessibilityRole="button" style={({ pressed }) => [style, pressed && !p.disabled ? { transform: [{ scale }], opacity: 0.92 } : null]} {...p}>{children}</Pressable>
  );
}

export function Sec({ t, more, onMore, tag, top = 34 }: { t: string; more?: string; onMore?: () => void; tag?: ReactNode; top?: number }) {
  return (
    <Rw g={12} px={20} style={{ justifyContent: 'space-between', marginTop: top, marginBottom: 14, minHeight: 30 }}>
      <T v="h2" style={{ flexShrink: 1 }} accessibilityRole="header">{t}</T>
      {tag}
      {more ? <Link t={more} onPress={onMore} arrow style={{ marginVertical: -8 }} /> : null}
    </Rw>
  );
}
export function Link({ t, onPress, arrow, style, c = 'brt' }: { t: string; onPress?: () => void; arrow?: boolean; style?: StyleProp<ViewStyle>; c?: string }) {
  return (
    <Tap onPress={onPress} accessibilityRole="link" hitSlop={6} style={[{ flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 44, minWidth: 44 }, style]}>
      <T f="b" size={14.5} c={c}>{t}</T>{arrow ? <Icon n="chevron-left" s={18} c={c} /> : null}
    </Tap>
  );
}
// Rows with a line between them
export function List({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return <View style={style}>{Children.toArray(children).map((x, i) => <View key={(x as any).key ?? i} style={i ? { borderTopWidth: 1, borderColor: c.line } : null}>{x}</View>)}</View>;
}
// A strip that scrolls sideways, starting at the reading side
export function Hs({ children, g = 12, style, px = 20 }: { children: ReactNode; g?: number; style?: StyleProp<ViewStyle>; px?: number }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={[{ gap: g, paddingHorizontal: px }, style]} keyboardShouldPersistTaps="handled">{children}</ScrollView>;
}

// ---------------------------------------------------------------- buttons
export type BtnKind = 'p' | 's' | 'g' | 'l' | 't' | 'w' | 'wh' | 'r' | 'ink';
export function Btn({ t, k = 'p', sm, icon, glyph, after, onPress, loading, disabled, style, color, label }: {
  t: string; k?: BtnKind; sm?: boolean; icon?: IconName; glyph?: string; after?: IconName; onPress?: () => void; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; color?: string; label?: string;
}) {
  const { c } = useTheme();
  const [bg, fg] = ({
    p: [c.br, '#fff'], s: [c.fld, c.ink], g: [c.gb, '#3a0712'], l: ['transparent', c.ink], t: ['transparent', c.brt],
    w: ['rgba(255,255,255,.14)', '#fff'], wh: ['#fff', '#7c1027'], r: [c.bads, c.bad], ink: [c.ik, '#fff'],
  } as const)[k];
  const fc = color ? (c[color as ColorKey] ?? color) : fg;
  const off = disabled || loading;
  return (
    <Tap
      onPress={onPress} disabled={off} accessibilityLabel={label || t} accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={[{
        minHeight: sm || k === 't' ? 44 : 54, borderRadius: sm ? 13 : 16, paddingHorizontal: sm ? 16 : 20, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, backgroundColor: bg, ...(k === 'p' ? WINEB : k === 'g' ? GOLDB : null),
        borderWidth: k === 'l' ? 1.5 : 0, borderColor: c.fld2, opacity: disabled ? 0.42 : 1,
      }, style]}
    >
      {loading ? <ActivityIndicator color={fc} size="small" /> : glyph ? <Glyph k={glyph} s={sm ? 19 : 21} c={fc} /> : icon ? <Icon n={icon} s={sm ? 19 : 21} c={fc} /> : null}
      <T f="b" size={sm ? 14.5 : 16} lh={sm ? 21 : 23} c={fc} center lines={2} style={{ flexShrink: 1 }}>{t}</T>
      {after && !loading ? <Icon n={after} s={20} c={fc} /> : null}
    </Tap>
  );
}

export function Badge({ n, style }: { n: number; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  if (!n) return null;
  return (
    <View style={[{ minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 6, backgroundColor: c.gold, alignItems: 'center', justifyContent: 'center' }, style]}>
      <T f="d" size={12} lh={17} c="#3a0712">{n > 99 ? '99+' : n}</T>
    </View>
  );
}
// kind: f filled, o on a photo, w on a dark block, none
export function Ib({ n, glyph, onPress, kind, on, badge, label, s = 22, c, box = 44, style }: {
  n?: IconName; glyph?: string; onPress?: () => void; kind?: 'f' | 'o' | 'w'; on?: boolean; badge?: number; label: string; s?: number; c?: string; box?: number; style?: StyleProp<ViewStyle>;
}) {
  const { c: k } = useTheme();
  const col = c ? (k[c as ColorKey] ?? c) : kind === 'o' ? (on ? k.gb : '#fff') : kind === 'w' ? (on ? k.gb : '#fff') : on ? k.brt : k.ink;
  return (
    <Tap onPress={onPress} accessibilityLabel={label} accessibilityState={on === undefined ? undefined : { selected: on }} hitSlop={2}
      style={[{ width: box, height: box, borderRadius: box > 50 ? 16 : 14, alignItems: 'center', justifyContent: 'center', ...(kind === 'f' ? surf(k) : null), backgroundColor: kind === 'f' ? k.card : kind === 'o' ? 'rgba(28,8,12,.42)' : kind === 'w' ? 'rgba(255,255,255,.14)' : 'transparent' }, style]}>
      {glyph ? <Glyph k={glyph} s={s} c={col} /> : <Icon n={n as IconName} s={s} c={col} fill={!!on && (n === 'heart' || n === 'star')} />}
      {badge ? <Badge n={badge} style={{ position: 'absolute', top: 3, start: 2 }} /> : null}
    </Tap>
  );
}

// ---------------------------------------------------------------- chips, tags, tabs
export function Chip({ t, on, onPress, icon, style, dark, n }: { t: string; on?: boolean; onPress?: () => void; icon?: IconName; style?: StyleProp<ViewStyle>; dark?: boolean; n?: number }) {
  const { c } = useTheme();
  const fg = dark ? (on ? '#3a0712' : '#fff') : on ? '#fff' : c.ink;
  return (
    <Tap onPress={onPress} accessibilityState={{ selected: !!on }} style={[{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 16, borderRadius: 13, borderWidth: dark ? 0 : 1, borderColor: on ? c.br : c.line, backgroundColor: dark ? (on ? c.gb : 'rgba(255,255,255,.12)') : on ? c.br : c.card }, style]}>
      {icon ? <Icon n={icon} s={18} c={fg} /> : null}
      <T f="s" size={14.5} c={fg} lines={1}>{t}{n === undefined ? '' : ' ' + num(n)}</T>
    </Tap>
  );
}
export type TagKind = '' | 'ok' | 'go' | 'bad' | 'br' | 'gb';
export function Tag({ t, k = '', icon, style }: { t: string; k?: TagKind; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const [bg, fg] = ({ '': [c.fld, c.ink], ok: [c.oks, c.ok], go: [c.gs, c.gk], bad: [c.bads, c.bad], br: [c.br, '#fff'], gb: [c.gb, '#3a0712'] } as const)[k];
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 26, paddingHorizontal: 9, borderRadius: 8, backgroundColor: bg, alignSelf: 'center' }, style]}>
      {icon ? <Icon n={icon} s={15} c={fg} /> : null}<T f="b" size={13} lh={20} c={fg} lines={1}>{t}</T>
    </View>
  );
}
export type Opt<K extends string | number = string> = { k: K; t: string; n?: number };
export function Tabs<K extends string | number>({ items, at, onPick, style }: { items: Opt<K>[]; at: K; onPick: (k: K) => void; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <View style={[{ borderBottomWidth: 1, borderColor: c.line }, style]}>
      <Hs g={22}>
        {items.map((x) => {
          const on = x.k === at;
          return (
            <Pressable key={String(x.k)} onPress={() => onPick(x.k)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ minHeight: 46, justifyContent: 'center', marginBottom: -1 }}>
              <Rw g={5}><T f={on ? 'x' : 's'} size={15} c={on ? 'ink' : 'ink3'}>{x.t}</T>{x.n !== undefined ? <T f="ds" size={13} c="ink3">{num(x.n)}</T> : null}</Rw>
              {on ? <View style={{ position: 'absolute', bottom: 0, start: 0, end: 0, height: 3, backgroundColor: c.brt }} /> : null}
            </Pressable>
          );
        })}
      </Hs>
    </View>
  );
}
export function Seg<K extends string | number>({ items, at, onPick, style }: { items: Opt<K>[]; at: K; onPick: (k: K) => void; style?: StyleProp<ViewStyle> }) {
  const { c, isDark } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', padding: 4, borderRadius: 15, backgroundColor: c.fld }, style]} accessibilityRole="tablist">
      {items.map((x) => {
        const on = x.k === at;
        return (
          <Pressable key={String(x.k)} onPress={() => onPick(x.k)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={[{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }, on ? { backgroundColor: isDark ? c.fld2 : c.card, boxShadow: isDark ? undefined : '0 2px 8px -2px rgba(110,24,48,.22)' } : null]}>
            <T f="b" size={14.5} c={on ? 'ink' : 'ink2'} center lines={1}>{x.t}{x.n ? ` ${num(x.n)}` : ''}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- the squares: progress, everywhere
export function Sq({ n, done, big, light, now = true, size = 13, max = 24, style }: { n: number; done: number; big?: boolean; light?: boolean; now?: boolean; size?: number; max?: number; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  // A long course is drawn as at most `max` squares, still in proportion
  const k = n > max ? max : Math.max(1, n), d = n > max ? (done / n) * max : done;
  const off = light ? 'rgba(255,255,255,.2)' : c.fld2, on = light ? c.gb : c.gold;
  return (
    <View accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: n, now: done }} style={[{ flexDirection: 'row', flexWrap: big ? 'nowrap' : 'wrap', gap: k > 16 ? 3 : 4 }, style]}>
      {Array.from({ length: k }, (_, i) => {
        const full = i < Math.floor(d + 1e-6), half = !full && i === Math.floor(d + 1e-6) && (now || n > max) && done < n;
        return (
          <View key={i} style={[{ height: size, backgroundColor: full ? on : off, justifyContent: 'flex-end' }, big ? { flex: 1 } : { width: size }]}>
            {half ? <View style={{ height: size / 2, backgroundColor: on }} /> : null}
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- rows
export type SqKind = '' | 'go' | 'ok' | 'bad' | 'br';
export function Sqi({ n, glyph, k = '', s = 22, box = 44, children }: { n?: IconName; glyph?: string; k?: SqKind; s?: number; box?: number; children?: ReactNode }) {
  const { c } = useTheme();
  const [bg, fg] = ({ '': [c.rs, c.brt], go: [c.gs, c.gk], ok: [c.oks, c.ok], bad: [c.bads, c.bad], br: [c.br, '#fff'] } as const)[k];
  return <View style={{ width: box, height: box, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: bg, ...(k === 'br' ? WINEB : null) }}>{children ?? (glyph ? <Glyph k={glyph} s={s} c={fg} /> : <Icon n={n as IconName} s={s} c={fg} />)}</View>;
}
export function Row({ icon, glyph, k, t, s, onPress, end, arrow = true, lead, badT, lines = 2, slines = 3 }: {
  icon?: IconName; glyph?: string; k?: SqKind; t: ReactNode; s?: ReactNode; onPress?: () => void; end?: ReactNode; arrow?: boolean; lead?: ReactNode; badT?: boolean; lines?: number; slines?: number;
}) {
  const inner = (
    <>
      {lead ?? (icon || glyph ? <Sqi n={icon} glyph={glyph} k={k} /> : null)}
      <F1>
        {typeof t === 'string' ? <T f="b" size={15.5} lh={24} lines={lines} c={badT ? 'bad' : 'ink'}>{t}</T> : t}
        {s ? (typeof s === 'string' ? <T size={13.5} lh={21.5} c="ink3" lines={slines}>{s}</T> : s) : null}
      </F1>
      {end}
      {arrow && onPress ? <Icon n="chevron-left" s={20} c="ink3" /> : null}
    </>
  );
  const st: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 9 };
  return onPress ? <Tap onPress={onPress} style={st} scale={0.985}>{inner}</Tap> : <View style={st}>{inner}</View>;
}

// ---------------------------------------------------------------- choices
export function Radio({ on }: { on: boolean }) {
  const { c } = useTheme();
  return <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: on ? 7 : 2, borderColor: on ? c.brt : c.ink3 }} />;
}
export function Option({ on, onPress, t, s, end, lead, children, dis }: { on: boolean; onPress: () => void; t: string; s?: string; end?: ReactNode; lead?: ReactNode; children?: ReactNode; dis?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ borderRadius: 18, borderWidth: 1.5, borderColor: on ? c.brt : c.line, backgroundColor: c.card }}>
      <Tap onPress={onPress} disabled={dis} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: dis }} scale={0.99} style={{ flexDirection: 'row', alignItems: 'center', gap: 13, minHeight: 70, paddingVertical: 10, paddingHorizontal: 14, opacity: dis ? 0.55 : 1 }}>
        <Radio on={on} />{lead}
        <F1><T f="b" size={15.5} lh={23}>{t}</T>{s ? <T size={13.5} lh={20.5} c="ink3">{s}</T> : null}</F1>
        {end}
      </Tap>
      {on ? children : null}
    </View>
  );
}
export function Check({ on, onPress, label, box = 26, children }: { on: boolean; onPress: () => void; label: string; box?: number; children?: ReactNode }) {
  const { c } = useTheme();
  const mark = <View style={{ width: box, height: box, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 0 : 2, borderColor: c.ink3, backgroundColor: on ? c.br : 'transparent' }}>{on ? <Icon n="check" s={box - 9} c="#fff" w={2.6} /> : null}</View>;
  return (
    <Tap onPress={onPress} accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: on }} hitSlop={10} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
      {mark}{children ? <F1>{children}</F1> : null}
    </Tap>
  );
}
// dark: on a coloured block, where the wine track would not be seen
export function Switch({ on, onChange, label, disabled, dark }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; dark?: boolean }) {
  const { c } = useTheme();
  const yes = dark ? '#dcb36a' : c.br, no = dark ? 'rgba(255,255,255,.28)' : c.fld2;
  return <RNSwitch value={on} onValueChange={onChange} disabled={disabled} accessibilityLabel={label} trackColor={{ true: yes, false: no }} thumbColor="#fff" ios_backgroundColor={no} {...(WEB ? { activeThumbColor: '#fff' } as object : {})} />;
}
export function Toggle({ icon, t, s, on, onChange, disabled }: { icon: IconName; t: string; s?: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <Row icon={icon} t={t} s={s} end={<Switch on={on} onChange={onChange} label={t} disabled={disabled} />} />;
}
export function Stars({ v, onPick, s = 34 }: { v: number; onPick?: (n: number) => void; s?: number }) {
  const { t } = useI18n();
  return (
    <Rw g={onPick ? 8 : 3}>
      {[1, 2, 3, 4, 5].map((i) => onPick
        ? <Tap key={i} onPress={() => onPick(i)} accessibilityLabel={t(`${i} من 5`, `${i} of 5`)} accessibilityState={{ selected: v === i }} hitSlop={6}><Icon n="star" s={s} c={i <= v ? 'gold' : 'fld2'} fill={i <= v} /></Tap>
        : <Icon key={i} n="star" s={s} c={i <= Math.round(v) ? 'gold' : 'fld2'} fill={i <= Math.round(v)} />)}
    </Rw>
  );
}
export function Acc({ t, children, first }: { t: string; children: ReactNode; first?: boolean }) {
  const { c } = useTheme();
  const [open, set] = useState(false);
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderColor: c.line }}>
      <Pressable onPress={() => set(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8 }}>
        <F1><T f="b" size={15.5} lh={25}>{t}</T></F1>
        <View style={{ transform: [{ rotate: open ? '45deg' : '0deg' }] }}><Icon n="plus" s={22} c="brt" /></View>
      </Pressable>
      {open ? <View style={{ paddingBottom: 16 }}>{typeof children === 'string' ? <T c="ink2" lh={28}>{children}</T> : children}</View> : null}
    </View>
  );
}

// ---------------------------------------------------------------- the clock on top of the screen
// Dark words on a light screen, light words over a photo; only the screen in front decides.
export function Clock({ light }: { light?: boolean }) {
  const front = useIsFocused();
  const { isDark } = useTheme();
  return front ? <StatusBar style={light || isDark ? 'light' : 'dark'} /> : null;
}
export function Note({ children, icon = 'info', style }: { children: ReactNode; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', gap: 11, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16, backgroundColor: c.gs }, style]}>
      <View style={{ marginTop: 2 }}><Icon n={icon} s={20} c="gk" /></View><F1>{isValidElement(children) ? children : <T size={14.5} lh={24.5}>{children}</T>}</F1>
    </View>
  );
}
