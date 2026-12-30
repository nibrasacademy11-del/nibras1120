// The root: fonts, language, colours, who is signed in; then the part of the app that is theirs.
// Visitors and customers get the academy's side, staff get the team's side. The server decides.
import { Alexandria_500Medium } from '@expo-google-fonts/alexandria/500Medium';
import { Alexandria_600SemiBold } from '@expo-google-fonts/alexandria/600SemiBold';
import { Alexandria_700Bold } from '@expo-google-fonts/alexandria/700Bold';
import { Cairo_400Regular } from '@expo-google-fonts/cairo/400Regular';
import { Cairo_500Medium } from '@expo-google-fonts/cairo/500Medium';
import { Cairo_600SemiBold } from '@expo-google-fonts/cairo/600SemiBold';
import { Cairo_700Bold } from '@expo-google-fonts/cairo/700Bold';
import { Cairo_800ExtraBold } from '@expo-google-fonts/cairo/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Asker, SheetHost, ThemeProvider, Toaster, useTheme } from '@/kit';
import { onAlertTap } from '@/lib/alerts';
import { I18nProvider, sideOf, useI18n } from '@/lib/i18n';
import { openLink } from '@/lib/links';
import { SessionProvider, useSession } from '@/lib/session';
import { Lock, OldVersion } from '@/screens/lock';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Gate({ fonts }: { fonts: boolean }) {
  const { me, isLoading, locked } = useSession();
  const { c } = useTheme();
  const { rtl } = useI18n();
  const ready = fonts && !isLoading;
  const staff = !!me?.user?.isStaff, must = !!me?.security?.mustChangePassword;
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);
  // A tapped alert that opened the app waits until the first page has sent the person to their home;
  // opened any earlier, that move would replace it and they would land on the home page.
  const path = usePathname();
  const [tapped, setTapped] = useState<{ link: string } | null>(null);
  const opened = useRef<object | null>(null);
  useEffect(() => onAlertTap((link) => setTapped({ link })), []);
  useEffect(() => {
    if (!tapped || opened.current === tapped || !ready || !me || must || path === '/') return;
    opened.current = tapped;
    openLink(tapped.link, staff);
  }, [tapped, ready, me, must, staff, path]);
  if (!ready) return null;
  // the browser build is told its side by name; the phone takes it from the app's own setting
  const side = Platform.OS === 'web' ? { dir: rtl ? 'rtl' : 'ltr' } : {};
  return (
    <View {...side} style={{ flex: 1, backgroundColor: c.bg, direction: sideOf(rtl) }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Protected guard={!me}>
          <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
          <Stack.Screen name="start" options={{ animation: 'fade' }} />
          <Stack.Screen name="login" />
          <Stack.Screen name="register" />
          <Stack.Screen name="forgot" />
          <Stack.Screen name="team-login" />
        </Stack.Protected>
        <Stack.Protected guard={must}><Stack.Screen name="new-password" options={{ animation: 'fade' }} /></Stack.Protected>
        <Stack.Protected guard={!must && !staff}><Stack.Screen name="(c)" options={{ animation: 'fade' }} /></Stack.Protected>
        <Stack.Protected guard={!must && staff}><Stack.Screen name="team" options={{ animation: 'fade' }} /></Stack.Protected>
      </Stack>
      <Asker />
      <OldVersion />
      <SheetHost />
      <Toaster />
      {locked && me ? <Lock /> : null}
    </View>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Alexandria_500Medium, Alexandria_600SemiBold, Alexandria_700Bold,
    Cairo_400Regular, Cairo_500Medium, Cairo_600SemiBold, Cairo_700Bold, Cairo_800ExtraBold,
  });
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <ThemeProvider>
          <SessionProvider>
            <Gate fonts={loaded || !!error} />
          </SessionProvider>
        </ThemeProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
