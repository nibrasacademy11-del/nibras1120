// The academy's side: visitors and customers. The five tabs, and every screen that opens over them.
import { Stack } from 'expo-router';
import { useTheme } from '@/kit';

export const unstable_settings = { initialRouteName: '(tabs)' };
export default function CustomerLayout() {
  const { c } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="search" options={{ animation: 'fade' }} />
      <Stack.Screen name="quiz/[id]" options={{ animation: 'slide_from_bottom' }} />
    </Stack>
  );
}
