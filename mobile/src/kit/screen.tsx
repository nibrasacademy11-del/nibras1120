// The frames of a screen: its header with the back arrow, the part that scrolls, the bar of
// actions at the bottom, and what shows while the server answers, or does not.
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, RefreshControl, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { errorText } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import type { Query } from '@/lib/query';
import { useBarSpace } from './bar-space';
import { Icon, Rise, type IconName } from './brand';
import { OX, WINE, useTheme } from './theme';
import { Btn, Clock, F1, Ib, Rw, T } from './ui';

export const goBack = (home = '/') => (router.canGoBack() ? router.back() : router.replace(home as any));

export function Top({ t, right, onBack, home }: { t?: string; right?: ReactNode; onBack?: () => void; home?: string }) {
  const { c } = useTheme();
  const { t: w } = useI18n();
  const top = useSafeAreaInsets().top;
  return (
    <Rw g={4} style={{ paddingTop: top, paddingHorizontal: 10, minHeight: top + 54, backgroundColor: c.bg }}>
      <Ib n="chevron-right" s={26} label={w('رجوع', 'Back')} onPress={onBack || (() => goBack(home))} />
      <F1><T f="d" size={18} lh={28} lines={1} accessibilityRole="header">{t || ''}</T></F1>
      {right}
    </Rw>
  );
}

export function Body({ children, px, refresh, onScroll, style, bottom = 28, grow }: {
  children: ReactNode; px?: number; refresh?: { refreshing: boolean; refresh: () => void } | null; onScroll?: (y: number) => void; style?: StyleProp<ViewStyle>; bottom?: number; grow?: boolean;
}) {
  const { c } = useTheme();
  const room = useBarSpace();
  return (
    <ScrollView
      style={{ flex: 1 }} contentContainerStyle={[{ paddingHorizontal: px, paddingBottom: bottom + room }, grow ? { flexGrow: 1 } : null, style]} showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" scrollEventThrottle={32}
      onScroll={onScroll ? (e: NativeSyntheticEvent<NativeScrollEvent>) => onScroll(e.nativeEvent.contentOffset.y) : undefined}
      refreshControl={refresh ? <RefreshControl refreshing={refresh.refreshing} onRefresh={refresh.refresh} tintColor={c.gold} colors={[OX]} progressBackgroundColor={c.card} /> : undefined}
    >{children}</ScrollView>
  );
}

// The bar of actions that stays at the bottom
export function Foot({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const b = useSafeAreaInsets().bottom;
  return <Rw g={12} px={20} style={[{ paddingTop: 12, paddingBottom: Math.max(b, 12) + 2, backgroundColor: c.bg, borderTopWidth: 1, borderColor: c.line }, style]}>{children}</Rw>;
}

export function Page({ t, right, foot, children, px = 20, refresh, scroll = true, onBack, home, light, style, grow, head }: {
  t?: string; right?: ReactNode; foot?: ReactNode; children: ReactNode; px?: number; refresh?: { refreshing: boolean; refresh: () => void } | null; scroll?: boolean; onBack?: () => void; home?: string; light?: boolean; style?: StyleProp<ViewStyle>; grow?: boolean; head?: ReactNode;
}) {
  const { c } = useTheme();
  const b = useSafeAreaInsets().bottom;
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.bg }}>
      <Clock light={light} />
      <Top t={t} right={right} onBack={onBack} home={home} />
      {head}
      {scroll ? <Body px={px} refresh={refresh} bottom={foot ? 24 : b + 28} style={style} grow={grow}>{children}</Body> : <View style={[{ flex: 1, paddingHorizontal: px }, style]}>{children}</View>}
      {foot ? <Foot>{foot}</Foot> : null}
    </KeyboardAvoidingView>
  );
}

// A header that floats over a photo and turns into a plain bar once the page is scrolled
export function useFly(at = 60) {
  const [solid, set] = useState(false);
  return { solid, onScroll: (y: number) => { const s = y > at; if (s !== solid) set(s); } };
}
export function Fly({ solid, t, left, right }: { solid: boolean; t?: string; left?: ReactNode; right?: (solid: boolean) => ReactNode }) {
  const { c } = useTheme();
  const { t: w } = useI18n();
  const top = useSafeAreaInsets().top;
  return (
    <Rw g={8} style={{ position: 'absolute', top: 0, start: 0, end: 0, paddingTop: top + 2, paddingBottom: 6, paddingHorizontal: 14, backgroundColor: solid ? c.bg : 'transparent', borderBottomWidth: 1, borderColor: solid ? c.line : 'transparent' }} pointerEvents="box-none">
      {left ?? <Ib n="chevron-right" s={26} kind={solid ? undefined : 'o'} label={w('رجوع', 'Back')} onPress={() => goBack()} />}
      <F1>{solid && t ? <T f="d" size={17} lh={26} lines={1}>{t}</T> : null}</F1>
      {right?.(solid)}
    </Rw>
  );
}

// ---------------------------------------------------------------- waiting, nothing, trouble
export function Loading({ h = 260 }: { h?: number }) {
  const { c } = useTheme();
  const { t } = useI18n();
  return <View style={{ height: h, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={t('جارٍ التحميل', 'Loading')}><ActivityIndicator color={c.gold} size="large" /></View>;
}
export function Empty({ icon = 'search', t, s, btn, onPress, children, top = 40 }: { icon?: IconName; t: string; s?: string; btn?: string; onPress?: () => void; children?: ReactNode; top?: number }) {
  return (
    <View style={{ alignItems: 'center', gap: 8, paddingTop: top, paddingBottom: 40, paddingHorizontal: 20 }}>
      <Icon n={icon} s={34} c="gold" />
      <T v="h3" center>{t}</T>
      {s ? <T v="sm" c="ink2" center>{s}</T> : null}
      {btn ? <Btn t={btn} sm onPress={onPress} style={{ marginTop: 10 }} /> : null}
      {children}
    </View>
  );
}
// The large empty page: a tab with nothing in it yet
export function Void({ icon, t, s, children }: { icon: IconName; t: string; s: string; children?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingTop: 50, paddingBottom: 40, paddingHorizontal: 34 }}>
      <Rise w={150} a={c.gold} b={c.fld2} />
      <View style={{ width: 104, height: 78, marginTop: -4, marginBottom: 22, alignItems: 'center', justifyContent: 'center', ...WINE, borderBottomStartRadius: 22, borderBottomEndRadius: 22 }}><Icon n={icon} s={40} c="#fff" /></View>
      <T v="h2" center>{t}</T>
      <T c="ink2" center style={{ marginTop: 6, marginBottom: 18 }}>{s}</T>
      {children}
    </View>
  );
}
export function Fail({ e, retry, top = 40 }: { e: unknown; retry?: () => void; top?: number }) {
  const { t, lang } = useI18n();
  const off = (e as any)?.code === 'OFFLINE';
  return <Empty top={top} icon={off ? 'wifi' : 'info'} t={off ? t('لا يوجد اتصال بالإنترنت', 'No internet connection') : t('تعذّر تحميل الصفحة', 'This page did not load')} s={off ? t('تأكد من الشبكة ثم حاول مرة أخرى.', 'Check your connection, then try again.') : errorText(e, lang)} btn={retry ? t('حاول مرة أخرى', 'Try again') : undefined} onPress={retry} />;
}
export function Q<D>({ q, children, load, top }: { q: Query<D>; children: (d: D) => ReactNode; load?: ReactNode; top?: number }) {
  if (q.data) return <>{children(q.data)}</>;
  if (q.loading || !q.error) return <>{load ?? <Loading />}</>;
  return <Fail e={q.error} retry={() => { q.reload(); }} top={top} />;
}
