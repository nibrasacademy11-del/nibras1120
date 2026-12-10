// The root: fonts, language, session, then the right part of the app for whoever is signed in:
// the sign-in screen, the customer's app, or the staff CRM. The server decides the role.
import {
  ElMessiri_600SemiBold, ElMessiri_700Bold,
} from '@expo-google-fonts/el-messiri';
import {
  IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold,
} from '@expo-google-fonts/ibm-plex-sans-arabic';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Brand } from '@/constants/brand';
import { I18nProvider } from '@/lib/i18n';
import { SessionProvider, useSession } from '@/lib/session';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Gate({ fontsReady }: { fontsReady: boolean }) {
  const { me, isLoading } = useSession();
  const ready = fontsReady && !isLoading;
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);
  if (!ready) return null;
  const staff = !!me?.user?.isStaff;
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Brand.ivory } }}>
        <Stack.Protected guard={!!me && !staff}>
          <Stack.Screen name="(customer)" />
        </Stack.Protected>
        <Stack.Protected guard={!!me && staff}>
          <Stack.Screen name="(staff)" />
        </Stack.Protected>
        <Stack.Protected guard={!me}>
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="register" />
          <Stack.Screen name="forgot" />
        </Stack.Protected>
        {/* open to everyone, signed in or not: the programs, articles, certificate checks, contact */}
        <Stack.Screen name="catalog" />
        <Stack.Screen name="program/[slug]" />
        <Stack.Screen name="articles" />
        <Stack.Screen name="verify" />
        <Stack.Screen name="contact" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    ElMessiri_600SemiBold, ElMessiri_700Bold,
    IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold,
  });
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <SessionProvider>
          <Gate fontsReady={loaded || !!error} />
        </SessionProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
