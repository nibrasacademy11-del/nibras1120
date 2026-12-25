import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Body, Btn, Chip, Cl, Clock, F1, Find, Ib, Link, ProgramRow, Rw, T, Void, goBack, useTheme } from '@/kit';
import { specsOf, useCatalog } from '@/lib/catalog';
import { norm } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { clearSearches, keepSearch, useSearches } from '@/lib/saved';
import { ArticleRow, SpecGrid, articleFind, programsOf, useArticles } from '@/screens/bits';
import { useTalk } from '@/screens/talk';

const HOT: [string, string][] = [['الموارد البشرية', 'Human resources'], ['PMP', 'PMP'], ['MBA', 'MBA'], ['الذكاء الاصطناعي', 'AI'], ['المحاسبة', 'Accounting'], ['الأمن السيبراني', 'Cybersecurity'], ['نظام العمل السعودي', 'Saudi labor law']];
export default function Search() {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const top = useSafeAreaInsets().top;
  const talk = useTalk();
  const { all } = useCatalog();
  const articles = useArticles();
  const old = useSearches();
  const [q, setQ] = useState('');
  const k = norm(q);
  const found = useMemo(() => {
    if (k.length < 2) return [];
    const rank = (p: (typeof all)[number]) => { const n = norm(p.name); return n.startsWith(k) ? 0 : n.includes(k) ? 1 : p.find.includes(k) ? 2 : p.topics.some((x) => norm(x).includes(k)) ? 3 : 9; };
    return all.map((p) => [rank(p), p] as const).filter((x) => x[0] < 9).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  }, [all, k]);
  const posts = k.length < 2 ? [] : (articles.data?.items || []).filter((a) => articleFind(a).includes(k));
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.bg }}>
      <Clock />
      <Rw g={8} style={{ paddingTop: top + 2, paddingStart: 10, paddingEnd: 20, paddingBottom: 4 }}>
        <Ib n="chevron-right" s={26} label={t('رجوع', 'Back')} onPress={() => goBack('/home')} />
        <F1><Find value={q} onChange={setQ} autoFocus placeholder={t('برنامج، تخصص، أو محور', 'Program, specialty or topic')} onSubmit={() => keepSearch(q)} /></F1>
      </Rw>
      <Body px={20}>
        {k.length < 2 ? (
          <>
            {old.length ? (
              <>
                <Rw style={{ justifyContent: 'space-between', marginTop: 10 }}><T v="h3">{t('بحثت عنها من قبل', 'Your last searches')}</T><Link t={t('مسح', 'Clear')} onPress={clearSearches} /></Rw>
                <Rw g={8} style={{ flexWrap: 'wrap', marginBottom: 10 }}>{old.map((x) => <Chip key={x} t={x} onPress={() => setQ(x)} />)}</Rw>
              </>
            ) : null}
            <T v="h3" style={{ marginTop: 18, marginBottom: 12 }}>{t('يبحث عنها كثيرون', 'Many people look for')}</T>
            <Rw g={8} style={{ flexWrap: 'wrap' }}>{HOT.map(([ar, en]) => <Chip key={ar} t={t(ar, en)} onPress={() => { setQ(t(ar, en)); keepSearch(t(ar, en)); }} />)}</Rw>
            <T v="h3" style={{ marginTop: 28, marginBottom: 14 }}>{t('أو ابدأ من التخصص', 'Or start from a specialty')}</T>
            <SpecGrid items={specsOf(all).slice(0, 9).map((x) => ({ k: x.k }))} />
          </>
        ) : found.length || posts.length ? (
          <>
            <T v="sm" f="s" c="ink3" style={{ marginTop: 12, marginBottom: 16 }}>{t(`${programsOf(found.length, 'ar')} في «${q.trim()}»`, `${programsOf(found.length, 'en')} for “${q.trim()}”`)}</T>
            <Cl g={20}>{found.slice(0, 40).map((p) => <ProgramRow key={p.id} p={p} />)}</Cl>
            {posts.length ? <><T v="h3" style={{ marginTop: 28, marginBottom: 12 }}>{t('مقالات', 'Articles')}</T><Cl g={14}>{posts.map((a) => <ArticleRow key={a._id} a={a} />)}</Cl></> : null}
          </>
        ) : (
          <Void icon="search" t={t('لا يوجد برنامج بهذا الاسم', 'No program by that name')} s={t('جرّب كلمة أخرى، أو اسأل مستشاراً تعليمياً.', 'Try another word, or ask an adviser.')}>
            <Btn glyph="wa" t={t('اسأل على واتساب', 'Ask on WhatsApp')} onPress={() => talk(t(`مرحباً نبراس، أبحث عن برنامج: ${q.trim()}`, `Hello Nibras, I am looking for: ${q.trim()}`))} />
          </Void>
        )}
        <View style={{ height: 10 }} />
      </Body>
    </KeyboardAvoidingView>
  );
}
