// The bar at the bottom: five places, the one you are in marked with a gold line
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { buzz } from './sheet';
import { useTheme } from './theme';
import { Badge, T } from './ui';

export type TabItem = { name: string; t: string; icon: (on: boolean) => ReactNode; badge?: number };
export function TabBar({ state, emitter, navigateToTab, items }: BottomTabBarProps & { items: TabItem[] }) {
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const now = state.routes[state.index]?.name;
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', paddingHorizontal: 6, paddingTop: 8, paddingBottom: Math.max(bottom, 10), backgroundColor: c.bg, borderTopWidth: 1, borderColor: c.line }}>
      {items.map((x) => {
        const route = state.routes.find((r) => r.name === x.name);
        if (!route) return null;
        const on = now === x.name;
        const go = () => {
          const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!on && !e.defaultPrevented) { buzz(); navigateToTab(route.key); }
        };
        return (
          <Pressable key={x.name} onPress={go} accessibilityRole="tab" accessibilityLabel={x.badge ? `${x.t}، ${x.badge}` : x.t} accessibilityState={{ selected: on }} style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
            {on ? <View style={{ position: 'absolute', top: -8, width: 22, height: 4, backgroundColor: c.gold }} /> : null}
            <View>{x.icon(on)}{x.badge ? <Badge n={x.badge} style={{ position: 'absolute', top: -6, start: 14 }} /> : null}</View>
            <T f={on ? 'x' : 's'} size={12.5} lh={17.5} c={on ? 'brt' : 'ink3'} lines={1}>{x.t}</T>
          </Pressable>
        );
      })}
    </View>
  );
}
