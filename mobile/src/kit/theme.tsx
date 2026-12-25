// The look of the app: the colours of the approved design, light and dark, and its two typefaces.
// Customers' screens sit on oxblood blocks, the team's on deep ink; everything else is shared.
import * as SystemUI from 'expo-system-ui';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { readJson, writeJson } from '@/lib/kv';

export const light = {
  bg: '#ffffff', fld: '#f6f2eb', fld2: '#ece5da', line: '#ece5da',
  ink: '#1c1013', ink2: '#594a4d', ink3: '#76686b',
  br: '#5a020e', brt: '#5a020e', gold: '#c8973e', gb: '#eac784', gs: '#f8edd5', gk: '#74530f', gn: '#a2741f',
  ok: '#17653f', oks: '#e2f1e9', bad: '#a3221b', bads: '#fbeae8',
  card: '#ffffff', bub: '#f6f2eb', ik: '#1e0a0e', ik2: '#34171d', soft: '#d9a9b2',
};
export type Colors = typeof light;
export type ColorKey = keyof Colors;
export const dark: Colors = {
  bg: '#150a0c', fld: '#221316', fld2: '#331f24', line: '#331f24',
  ink: '#fbf4ec', ink2: '#d5c6c0', ink3: '#a99a95',
  br: '#9c2239', brt: '#f0b9a9', gold: '#d9aa52', gb: '#eac784', gs: '#3a2a12', gk: '#efcd8c', gn: '#d9aa52',
  ok: '#83d8a6', oks: '#14331f', bad: '#ff9d94', bads: '#43171a',
  card: '#1d1013', bub: '#2a191d', ik: '#2a1217', ik2: '#43212a', soft: '#6d2a38',
};

// The same in both modes: words on a photo or on a coloured block
export const OX = '#5a020e', DEEP = '#2c030a', CREAM = '#ecd9cf', GOLD = '#eac784', INKD = '#1e0a0e';

export const F = {
  r: 'Cairo_400Regular', m: 'Cairo_500Medium', s: 'Cairo_600SemiBold', b: 'Cairo_700Bold', x: 'Cairo_800ExtraBold',
  dm: 'Alexandria_500Medium', ds: 'Alexandria_600SemiBold', d: 'Alexandria_700Bold',
} as const;

export type Mode = 'auto' | 'light' | 'dark';
type Ctx = { c: Colors; isDark: boolean; mode: Mode; setMode: (m: Mode) => void };
const ThemeCtx = createContext<Ctx>({ c: light, isDark: false, mode: 'auto', setMode: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, set] = useState<Mode>(() => readJson<Mode>('theme', 'auto'));
  const isDark = mode === 'auto' ? system === 'dark' : mode === 'dark';
  const c = isDark ? dark : light;
  useEffect(() => { SystemUI.setBackgroundColorAsync(c.bg).catch(() => {}); }, [c.bg]);
  const setMode = useCallback((m: Mode) => { set(m); writeJson('theme', m); }, []);
  const value = useMemo(() => ({ c, isDark, mode, setMode }), [c, isDark, mode, setMode]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);
