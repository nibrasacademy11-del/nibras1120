// The bar at the bottom: it floats over the page, and a notch in its top edge slides to the place you
// are in and holds that place's icon in a gold circle. Customers see it in oxblood, the team in ink.
// The notch is one long drawing moved behind a rounded window, so the phone animates it by itself.
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Keyboard, Platform, Pressable, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useI18n } from '@/lib/i18n';
import { useAnimatedValue } from './anim';
import { BAR, BarSpace, useBarBottom } from './bar-space';
import { buzz } from './sheet';
import { CREAM, GOLD, GOLDB, OX, useTheme } from './theme';
import { Badge, T } from './ui';

export type TabItem = { name: string; t: string; icon: (on: boolean, color: string) => ReactNode; badge?: number };

export function BarRoom({ children }: { children: ReactNode }) {
  return <BarSpace.Provider value={useBarBottom() + BAR.h + BAR.up}>{children}</BarSpace.Provider>;
}

// The top edge, 2w wide, with the notch in its middle
const edge = (w: number) => `M0 .5H${w - 39}C${w - 32} .5 ${w - 31} 4 ${w - 29.5} 9C${w - 26} 23 ${w - 15} 32 ${w} 32S${w + 26} 23 ${w + 29.5} 9C${w + 31} 4 ${w + 32} .5 ${w + 39} .5H${2 * w}`;

export function TabBar({ state, emitter, navigateToTab, items, team }: BottomTabBarProps & { items: TabItem[]; team?: boolean }) {
  const { isDark } = useTheme();
  const { rtl } = useI18n();
  const bottom = useBarBottom();
  const w = Math.min(useWindowDimensions().width - BAR.side * 2, 480);
  const shown = items.filter((x) => state.routes.some((r) => r.name === x.name));
  const now = state.routes[state.index]?.name;
  const at = shown.findIndex((x) => x.name === now);   // -1: a page opened from a link, not in this bar
  const small = w < 310, pad = small ? 8 : 20, cell = (w - pad * 2) / Math.max(shown.length, 1);
  const from = pad + (Math.max(at, 0) + 0.5) * cell;
  const x = rtl ? w - from : from;
  const pos = useAnimatedValue(x);
  const last = useRef(w);
  const [calm, setCalm] = useState(false);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setCalm).catch(() => {});
    const a = Keyboard.addListener('keyboardDidShow', () => setTyping(true)), b = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  useEffect(() => {
    if (calm || last.current !== w) { last.current = w; pos.setValue(x); return; }
    const move = Animated.spring(pos, { toValue: x, damping: 18, stiffness: 190, mass: 0.9, useNativeDriver: Platform.OS !== 'web' });
    move.start();
    return () => move.stop();
  }, [x, w, calm, pos]);
  if (typing) return null;

  const [fill, low] = team ? (isDark ? ['#4a2230', '#2d121b'] : ['#3d1a26', '#210d15']) : (isDark ? ['#8a1c36', '#5a0c1f'] : ['#86152f', '#5c0a1d']);
  const line = isDark ? 'rgba(255,255,255,.2)' : 'rgba(255,226,190,.3)';
  const long = edge(w);
  // `start` is the right side in Arabic, where a 2w drawing already has its middle on the bar's left end
  const slide = Animated.subtract(pos, rtl ? 0 : w);
  const dot = Animated.subtract(pos, rtl ? w - BAR.dot / 2 : BAR.dot / 2);
  const current = at < 0 ? null : shown[at];
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', start: 0, end: 0, bottom, alignItems: 'center' }}>
      <View accessibilityRole="tablist" style={{ width: w, height: BAR.h, borderRadius: BAR.r, boxShadow: '0 16px 30px -12px rgba(82,8,24,.55)' }}>
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, start: 0, width: w, height: BAR.h, borderRadius: BAR.r, overflow: 'hidden', backgroundColor: current ? undefined : fill }}>
          {current ? (
            <Animated.View style={{ position: 'absolute', top: 0, start: 0, width: w * 2, height: BAR.h, transform: [{ translateX: slide }] }}>
              <Svg width={w * 2} height={BAR.h}>
                <Defs><LinearGradient id="bar" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={fill} /><Stop offset="1" stopColor={low} /></LinearGradient></Defs>
                <Path d={`${long}V${BAR.h}H0Z`} fill="url(#bar)" />
                <Path d={long} fill="none" stroke={line} strokeWidth={1} />
              </Svg>
            </Animated.View>
          ) : null}
        </View>
        {current ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', top: -BAR.up, start: 0, width: BAR.dot, height: BAR.dot, borderRadius: BAR.dot / 2, alignItems: 'center', justifyContent: 'center', ...GOLDB, boxShadow: '0 6px 14px -4px rgba(140,90,20,.55)', transform: [{ translateX: dot }] }}>
            {current.icon(true, OX)}
          </Animated.View>
        ) : null}
        <View style={{ flex: 1, flexDirection: 'row', paddingHorizontal: pad }}>
          {shown.map((i) => {
            const route = state.routes.find((r) => r.name === i.name)!;
            const on = now === i.name;
            const go = () => {
              const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!on && !e.defaultPrevented) { buzz(); navigateToTab(route.key); }
            };
            return (
              <Pressable key={i.name} onPress={go} hitSlop={on ? { top: BAR.up } : undefined} accessibilityRole="tab" accessibilityLabel={i.badge ? `${i.t}، ${i.badge}` : i.t} accessibilityState={{ selected: on }} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 9, gap: 3 }}>
                {on ? null : i.icon(false, CREAM)}
                <T f={on && !small ? 'x' : 's'} size={small ? 11 : 12} lh={17} c={on ? GOLD : CREAM} lines={1} style={{ marginHorizontal: -4 }}>{i.t}</T>
                {i.badge ? <Badge n={i.badge} style={{ position: 'absolute', top: on ? -BAR.up - 2 : 5, start: cell / 2 + (on ? 12 : 4), borderWidth: 1.5, borderColor: fill, height: 20, ...(on ? { backgroundColor: isDark ? CREAM : '#fff' } : {}) }} /> : null}
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}
