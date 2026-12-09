// The app's building blocks in the Nibras look. Every piece follows the language direction
// (Arabic right to left, English left to right) from useI18n.
import { type ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View,
  type StyleProp, type TextStyle, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Brand, Fonts, Radius, Shadow, Space } from '@/constants/brand';
import { useI18n } from '@/lib/i18n';

type TextProps = { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number; selectable?: boolean };

export function T({ children, style, numberOfLines, selectable }: TextProps) {
  const { start, rtl } = useI18n();
  return (
    <Text selectable={selectable} numberOfLines={numberOfLines} style={[s.text, { textAlign: start, writingDirection: rtl ? 'rtl' : 'ltr' }, style]}>
      {children}
    </Text>
  );
}

export function Title({ children, style }: TextProps) {
  return <T style={[s.title, style]}>{children}</T>;
}

export function Muted({ children, style, numberOfLines }: TextProps) {
  return <T numberOfLines={numberOfLines} style={[s.muted, style]}>{children}</T>;
}

// A screen: ivory background, safe areas, pull to refresh
export function Screen({ children, onRefresh, refreshing = false, scroll = true, padded = true }: {
  children: ReactNode; onRefresh?: () => void; refreshing?: boolean; scroll?: boolean; padded?: boolean;
}) {
  const { rtl } = useI18n();
  const inner = <View style={[padded && s.pad, { direction: rtl ? 'rtl' : 'ltr' }]}>{children}</View>;
  return (
    <SafeAreaView edges={['top']} style={s.screen}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={s.scrollContent}
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Brand.primary} colors={[Brand.primary]} /> : undefined}
        >
          {inner}
        </ScrollView>
      ) : inner}
    </SafeAreaView>
  );
}

export function Card({ children, style, tone = 'plain' }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'plain' | 'brand' | 'gold' }) {
  return <View style={[s.card, tone === 'brand' && s.cardBrand, tone === 'gold' && s.cardGold, style]}>{children}</View>;
}

export function Row({ children, style, gap = Space.sm }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Button({ title, onPress, kind = 'primary', disabled, busy, small, style }: {
  title: string; onPress?: () => void; kind?: 'primary' | 'gold' | 'ghost' | 'light' | 'wa'; disabled?: boolean; busy?: boolean; small?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const bg = { primary: Brand.primary, gold: Brand.gold, ghost: 'transparent', light: Brand.onDark, wa: '#1f9d55' }[kind];
  const fg = { primary: Brand.white, gold: Brand.white, ghost: Brand.primary, light: Brand.primary, wa: Brand.white }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        s.btn,
        small && s.btnSmall,
        { backgroundColor: bg, borderColor: kind === 'ghost' ? Brand.primaryBorder : bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, small && s.btnTextSmall, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Pill({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'ok' | 'gold' | 'brand' | 'danger' }) {
  const c = {
    muted: [Brand.sand, Brand.muted],
    ok: [Brand.successLight, Brand.success],
    gold: [Brand.goldLight, Brand.goldDark],
    brand: [Brand.primaryLight, Brand.primary],
    danger: [Brand.dangerLight, Brand.danger],
  }[tone];
  return <View style={[s.pill, { backgroundColor: c[0] }]}><Text style={[s.pillText, { color: c[1] }]}>{children}</Text></View>;
}

export function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <View style={s.section}>
      <Row style={{ justifyContent: 'space-between', marginBottom: Space.sm }}>
        <Row gap={8}><View style={s.sectionMark} /><Text style={s.sectionTitle}>{title}</Text></Row>
        {action}
      </Row>
      {children}
    </View>
  );
}

export function ProgressBar({ percent }: { percent: number }) {
  const p = Math.max(0, Math.min(100, Math.round(percent || 0)));
  return (
    <View style={s.track}>
      <View style={[s.fill, { width: `${p}%` }]} />
    </View>
  );
}

export function Loading() {
  const { t } = useI18n();
  return (
    <View style={s.center}>
      <ActivityIndicator color={Brand.primary} size="large" />
      <Muted style={{ marginTop: Space.sm, textAlign: 'center' }}>{t('loading')}</Muted>
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <Card style={{ alignItems: 'center', gap: Space.md }}>
      <Text style={[s.muted, { textAlign: 'center' }]}>{message}</Text>
      {onRetry && <Button title={t('retry')} kind="ghost" small onPress={onRetry} />}
    </Card>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: Space.xl }}>
      <Text style={s.emptyMark}>◆</Text>
      <Text style={[s.muted, { textAlign: 'center' }]}>{text}</Text>
    </Card>
  );
}

// Loading, error or the content, for a useApi state
export function Loaded<D>({ state, children }: { state: { data: D | null; error: string; loading: boolean; reload: () => void }; children: (d: D) => ReactNode }) {
  if (state.loading && !state.data) return <Loading />;
  if (state.error && !state.data) return <ErrorState message={state.error} onRetry={state.reload} />;
  if (!state.data) return null;
  return <>{children(state.data)}</>;
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Brand.ivory },
  scrollContent: { paddingBottom: Space.xxl },
  pad: { paddingHorizontal: Space.lg, paddingTop: Space.md, gap: Space.lg },
  text: { fontFamily: Fonts.body, color: Brand.text, fontSize: 15, lineHeight: 24 },
  title: { fontFamily: Fonts.display, color: Brand.primary, fontSize: 24, lineHeight: 34 },
  muted: { fontFamily: Fonts.body, color: Brand.muted, fontSize: 13, lineHeight: 20 },
  card: { backgroundColor: Brand.card, borderRadius: Radius.lg, borderWidth: 1, borderColor: Brand.border, padding: Space.lg, gap: Space.sm, ...Shadow },
  cardBrand: { backgroundColor: Brand.primary, borderColor: Brand.primary },
  cardGold: { backgroundColor: Brand.goldLight, borderColor: '#ead7ae' },
  btn: { minHeight: 50, borderRadius: Radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Space.lg },
  btnSmall: { minHeight: 38, borderRadius: Radius.sm, paddingHorizontal: Space.md },
  btnText: { fontFamily: Fonts.bodySemi, fontSize: 16 },
  btnTextSmall: { fontSize: 13 },
  pill: { borderRadius: Radius.pill, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' },
  pillText: { fontFamily: Fonts.bodySemi, fontSize: 11.5 },
  section: { gap: 0 },
  sectionMark: { width: 4, height: 18, borderRadius: 2, backgroundColor: Brand.gold },
  sectionTitle: { fontFamily: Fonts.displaySemi, fontSize: 18, color: Brand.primaryDark },
  track: { height: 8, borderRadius: 4, backgroundColor: Brand.sand, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: Brand.gold },
  center: { alignItems: 'center', justifyContent: 'center', paddingVertical: Space.xxl },
  emptyMark: { color: Brand.gold, fontSize: 18, marginBottom: Space.sm },
});
