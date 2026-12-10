// The customer's app: the tabs, and the pages opened from them on top (with a back arrow)
import { Stack } from 'expo-router';
import { Brand } from '@/constants/brand';

export const unstable_settings = { anchor: '(tabs)' };

export default function CustomerStack() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Brand.ivory } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="payments" />
      <Stack.Screen name="profile" />
      <Stack.Screen name="complaints" />
      <Stack.Screen name="quiz" />
    </Stack>
  );
}
