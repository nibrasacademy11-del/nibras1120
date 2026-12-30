// The look of the app: the colours of the approved design, light and dark, and its two typefaces.
// Customers' screens sit on oxblood blocks, the team's on deep ink; everything else is shared.
import * as SystemUI from 'expo-system-ui';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme, type ViewStyle } from 'react-native';
import { readJson, writeJson } from '@/lib/kv';

export const light = {
  bg: '#fbf7f2', card: '#ffffff', edge: '#f1e6dd', fld: '#f5ece4', fld2: '#e9dbd0', line: '#eee2d8',
  ink: '#2a1117', ink2: '#5e464b', ink3: '#7a6366',
  br: '#7c1027', brt: '#861530', rs: '#faeae7', gold: '#cf9f52', gb: '#f0d29a', gs: '#fbf0db', gk: '#79531a', gn: '#a2741f',
  ok: '#1b6e4b', oks: '#e3f2ea', bad: '#b5301c', bads: '#fdece7',
  bub: '#ffffff', ik: '#34151f', ik2: '#4e2732', soft: '#e7bfba',
};
export type Colors = typeof light;
export type ColorKey = keyof Colors;
export const dark: Colors = {
  bg: '#150b0e', card: '#21141a', edge: '#33212a', fld: '#2a1b21', fld2: '#3d2931', line: '#33212a',
  ink: '#fbf3ec', ink2: '#d9c8c4', ink3: '#b09e9c',
  br: '#94203c', brt: '#f3bfb4', rs: '#3c1b25', gold: '#dcb36a', gb: '#f0d29a', gs: '#3b2b15', gk: '#f1d7a4', gn: '#dcb36a',
  ok: '#8bdcb0', oks: '#153526', bad: '#ffa593', bads: '#46201a',
  bub: '#21141a', ik: '#34151f', ik2: '#4e2732', soft: '#7a3345',
};

// The same in both modes: words on a photo or on a coloured block
export const OX = '#7c1027', DEEP = '#3a0712', CREAM = '#f3dfd6', GOLD = '#f0d29a', INKD = '#34151f';

// The coloured blocks are light at the top and deepen downwards, so they have depth instead of lying
// flat. Their top is the plain colour above, which the squares climbing into a photo are drawn in.
const fall = (top: string, low: string) => ({ backgroundColor: top, backgroundImage: `linear-gradient(180deg, ${top} 0%, ${low} 100%)` }) as ViewStyle;
export const WINE = fall(OX, '#520818');
export const INK = fall(INKD, '#1d0a11');
export const WINEB = fall('#8f1b37', '#6c0d22');   // a button
export const GOLDB = fall('#f8e4b9', '#e7c385');
// where a page ends in a block, what shows if it is pulled further
export const WINE_LOW = '#520818', INK_LOW = '#1d0a11';

// A program's level: champagne, rose, wine, ink. top is its plain colour, shape the drawing on it.
export const LEVEL: Record<'course' | 'diploma' | 'master' | 'phd', { fill: ViewStyle; top: string; shape: string; ink: string; note: string }> = {
  course: { fill: fall('#fbecca', '#f1d49c'), top: '#fbecca', shape: '#a87728', ink: DEEP, note: '#6b4713' },
  diploma: { fill: fall('#f9e0da', '#eabfb6'), top: '#f9e0da', shape: OX, ink: DEEP, note: OX },
  master: { fill: WINE, top: OX, shape: GOLD, ink: '#fff', note: GOLD },
  phd: { fill: INK, top: INKD, shape: GOLD, ink: '#fff', note: GOLD },
};
// A card: white on the pearl page, with a hair of an edge and a soft wine-tinted shadow
export const surf = (c: Colors): ViewStyle => ({ backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, boxShadow: c.card === '#ffffff' ? '0 8px 20px -10px rgba(110,24,48,.18)' : undefined });

export const F = {
  r: 'Cairo_400Regular', m: 'Cairo_500Medium', s: 'Cairo_600SemiBold', b: 'Cairo_700Bold', x: 'Cairo_800ExtraBold',
  dm: 'Alexandria_500Medium', ds: 'Alexandria_600SemiBold', d: 'Alexandria_700Bold',
} as const;

export type Mode = 'auto' | 'light' | 'dark';
type Ctx = { c: Colors; isDark: boolean; mode: Mode; setMode: (m: Mode) => void };
export const ThemeCtx = createContext<Ctx>({ c: light, isDark: false, mode: 'light', setMode: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, set] = useState<Mode>(() => readJson<Mode>('theme', 'light'));
  const isDark = mode === 'auto' ? system === 'dark' : mode === 'dark';
  const c = isDark ? dark : light;
  useEffect(() => { SystemUI.setBackgroundColorAsync(c.bg).catch(() => {}); }, [c.bg]);
  const setMode = useCallback((m: Mode) => { set(m); writeJson('theme', m); }, []);
  const value = useMemo(() => ({ c, isDark, mode, setMode }), [c, isDark, mode, setMode]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);
