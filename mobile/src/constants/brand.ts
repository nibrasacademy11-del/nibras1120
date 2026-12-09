// Nibras brand, the same as the website and the portal: oxblood from the logo, antique gold, warm ivory.
import { Platform } from 'react-native';

export const Brand = {
  primary: '#5a020e',
  primaryHover: '#7a0f20',
  primaryDark: '#2f0108',
  primaryLight: '#f9eeee',
  primaryBorder: '#ecd6d6',
  gold: '#b98a35',
  goldBright: '#e0bc72',
  goldLight: '#f8efdc',
  goldDark: '#8a6420',
  ink: '#1d1416',
  text: '#2a2023',
  muted: '#62555a',
  ivory: '#fbf7f0',
  sand: '#f3ece0',
  card: '#fffdf9',
  border: '#e6dccd',
  onDark: '#f7efe2',
  onDarkMuted: '#d9c9b8',
  success: '#1d7a4f',
  successLight: '#e6f3ec',
  warning: '#a4650a',
  danger: '#b3261e',
  dangerLight: '#fdf1ef',
  white: '#ffffff',
} as const;

// Font family names as loaded in the root layout (useFonts keys)
export const Fonts = {
  display: 'ElMessiri_700Bold',
  displaySemi: 'ElMessiri_600SemiBold',
  body: 'IBMPlexSansArabic_400Regular',
  bodyMedium: 'IBMPlexSansArabic_500Medium',
  bodySemi: 'IBMPlexSansArabic_600SemiBold',
  bodyBold: 'IBMPlexSansArabic_700Bold',
} as const;

export const Radius = { sm: 10, md: 16, lg: 22, pill: 999 } as const;
export const Space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const Shadow = Platform.select({
  web: { boxShadow: '0 10px 30px -18px rgba(47,1,8,.35)' },
  default: { shadowColor: '#2f0108', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
}) as object;
