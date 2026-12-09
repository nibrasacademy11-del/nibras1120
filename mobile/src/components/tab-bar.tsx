// Shared look of the bottom tabs for both parts of the app. The bar follows the language
// direction, so in Arabic the first tab sits on the right.
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';
import { Brand, Fonts } from '@/constants/brand';

type IconName = ComponentProps<typeof Ionicons>['name'];

export function tabIcon(name: IconName, active: IconName) {
  return function Icon({ color, focused, size }: { color: ColorValue; focused: boolean; size: number }) {
    return <Ionicons name={focused ? active : name} size={size - 1} color={String(color ?? Brand.primary)} />;
  };
}

export function tabOptions(rtl: boolean) {
  return {
    headerShown: false,
    tabBarActiveTintColor: Brand.primary,
    tabBarInactiveTintColor: '#9b8b86',
    tabBarStyle: { backgroundColor: Brand.card, borderTopColor: Brand.border, direction: rtl ? 'rtl' : 'ltr', height: 64, paddingTop: 6 },
    tabBarLabelStyle: { fontFamily: Fonts.bodySemi, fontSize: 11.5 },
    sceneStyle: { backgroundColor: Brand.ivory },
  } as const;
}
