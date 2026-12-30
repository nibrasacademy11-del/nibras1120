// Arabic first (right to left), and English for customers who want it. A screen writes both
// wordings side by side: t('حسابي', 'My account'). The team's side is Arabic, like their CRM.
// The phone build is right-to-left natively (app.json); English turns the root view back.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { readJson, writeJson } from './kv';

export type Lang = 'ar' | 'en';
type Ctx = {
  lang: Lang;
  rtl: boolean;
  setLang: (l: Lang) => void;
  t: (ar: string, en?: string) => string;
  pick: (ar?: string | null, en?: string | null) => string;
};

const make = (lang: Lang, setLang: (l: Lang) => void): Ctx => ({
  lang,
  rtl: lang === 'ar',
  setLang,
  t: (ar, en) => (lang === 'en' && en ? en : ar),
  pick: (ar, en) => String((lang === 'en' ? en || ar : ar || en) || ''),
});
export const I18nCtx = createContext<Ctx>(make('ar', () => {}));

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>(() => readJson<Lang>('lang', 'ar'));
  const setLang = useCallback((l: Lang) => { set(l); writeJson('lang', l); }, []);
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
      document.documentElement.lang = lang;
    }
  }, [lang]);
  const value = useMemo(() => make(lang, setLang), [lang, setLang]);
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

// The team's screens stay in Arabic, whatever language the customer side was set to
export function ArabicOnly({ children }: { children: ReactNode }) {
  const outer = useContext(I18nCtx);
  const value = useMemo(() => make('ar', outer.setLang), [outer.setLang]);
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

// The side a page is written from. An iPhone is told both, so the very first opening is already
// right-to-left; Android has it from the app itself and is told only when the page turns to English.
export const sideOf = (rtl: boolean) => (rtl ? (Platform.OS === 'ios' ? 'rtl' as const : undefined) : 'ltr' as const);

export const useI18n = () => useContext(I18nCtx);
