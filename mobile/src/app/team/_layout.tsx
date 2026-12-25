// The team's side: the CRM in the hand, in Arabic, each position with its own screens
import { Stack } from 'expo-router';
import { useTheme } from '@/kit';
import { ArabicOnly } from '@/lib/i18n';

export const unstable_settings = { initialRouteName: '(tabs)' };
export default function TeamLayout() {
  const { c } = useTheme();
  return (
    <ArabicOnly>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="find" options={{ animation: 'fade' }} />
        <Stack.Screen name="scan" options={{ animation: 'slide_from_bottom' }} />
      </Stack>
    </ArabicOnly>
  );
}
