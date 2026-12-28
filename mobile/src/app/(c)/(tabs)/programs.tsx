import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Chip, Clock, Empty, F1, Fail, Hs, Ib, Icon, Link, Loading, ProgramRow, Rw, Sheet, T, Tabs, Tap, buzz, specName, toast, useTheme } from '@/kit';
import { SELLS } from '@/lib/shop';
import { setBrowse, useBrowse, type Sort } from '@/lib/browse';
import { LEVELS, LV, SPEC, useCatalog } from '@/lib/catalog';
import { useI18n } from '@/lib/i18n';
import { readJson, writeJson } from '@/lib/kv';
import { useCart, useFavs } from '@/lib/saved';
import { GridCard, programsOf } from '@/screens/bits';

export default function Programs() {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const top = useSafeAreaInsets().top;
  const { all, loading, error, reload, refreshing, refresh } = useCatalog();
  const { level, spec, sort, compare } = useBrowse();
  const favs = useFavs(), cart = useCart();
  const [grid, setGrid] = useState(() => readJson('grid', false));
  const [sheet, setSheet] = useState(false);
  const cmp = compare !== null, two = grid && !cmp;
  let list = all.filter((p) => (!level || p.level === level) && (!spec || p.key === spec));
  if (sort === 'up') list = [...list].sort((a, b) => a.price - b.price);
  if (sort === 'down') list = [...list].sort((a, b) => b.price - a.price);
  if (sort === 'az') list = [...list].sort((a, b) => a.name.localeCompare(b.name, lang));
  const nf = (spec ? 1 : 0) + (sort ? 1 : 0);
  const pick = (id: string) => {
    const now = compare || [];
    if (now.includes(id)) setBrowse({ compare: now.filter((x) => x !== id) });
    else if (now.length < 3) { buzz(); setBrowse({ compare: [...now, id] }); } else toast(t('المقارنة بين ثلاثة برامج فقط', 'You can compare three programs'), true);
  };
  const SORTS: [Sort, string][] = [['', t('المقترح', 'Suggested')], ...(SELLS ? [['up', t('الأقل رسوماً', 'Lowest fee')], ['down', t('الأعلى رسوماً', 'Highest fee')]] as [Sort, string][] : []), ['az', t('أبجدياً', 'A to Z')]];
  const head = (
    <View>
      <Rw px={20} style={{ minHeight: 52 }}>
        <F1><T v="h1" accessibilityRole="header">{t('البرامج', 'Programs')}</T></F1>
        <Ib n="heart" s={23} badge={favs.length} label={t('المفضلة', 'Saved')} onPress={() => router.push('/fav' as any)} />
        {SELLS ? <Ib n="shopping-bag" s={23} badge={cart.length} label={t('السلة', 'Cart')} onPress={() => router.push('/cart' as any)} style={{ marginEnd: -10 }} /> : null}
      </Rw>
      <Tap onPress={() => router.push('/search' as any)} accessibilityLabel={t('ابحث في البرامج', 'Search the programs')} style={{ flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 52, marginTop: 2, marginHorizontal: 20, paddingHorizontal: 18, borderRadius: 16, backgroundColor: c.fld }}>
        <Icon n="search" s={21} c="brt" /><T f="m" size={15.5} c="ink3">{t('برنامج، تخصص، أو محور', 'Program, specialty or topic')}</T>
      </Tap>
      <Tabs style={{ marginTop: 8 }} at={level} onPick={(k) => setBrowse({ level: k })} items={[{ k: '' as const, t: t('الكل', 'All'), n: all.length }, ...LEVELS.map((l) => ({ k: l, t: LV[l].many[lang], n: all.filter((p) => p.level === l).length }))]} />
      <Rw style={{ paddingTop: 14, paddingBottom: 6, paddingEnd: 20 }}>
        <F1>
          <Hs g={8}>
            <Chip icon="sliders-horizontal" t={t('تصفية', 'Filter')} n={nf || undefined} onPress={() => setSheet(true)} />
            <Chip icon="git-compare" t={t('قارن', 'Compare')} on={cmp} onPress={() => setBrowse({ compare: cmp ? null : [] })} />
            <Chip t={t('التخصصات', 'Specialties')} onPress={() => router.push('/specs' as any)} />
          </Hs>
        </F1>
        {cmp ? null : <Ib n={grid ? 'list' : 'layout-grid'} s={21} kind="f" label={grid ? t('عرض كقائمة', 'Show as a list') : t('عرض كشبكة', 'Show as a grid')} onPress={() => { setGrid(!grid); writeJson('grid', !grid); }} />}
      </Rw>
      {spec ? <Rw px={20} style={{ paddingTop: 6 }}><Chip on icon="x" t={specName(spec, lang)} onPress={() => setBrowse({ spec: '' })} /></Rw> : null}
      {cmp ? <T v="sm" f="s" c="ink2" style={{ paddingHorizontal: 20, paddingTop: 8 }}>{t('اختر برنامجين أو ثلاثة لتقارن بينها.', 'Pick two or three programs to compare.')}</T> : level ? <T v="sm" f="s" c="ink2" style={{ paddingHorizontal: 20, paddingTop: 8 }}>{LV[level].tag[lang]}</T> : null}
      <View style={{ height: 14 }} />
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: top + 2 }}>
      <Clock />
      <FlatList
        key={two ? 'grid' : 'list'} data={list} keyExtractor={(p) => p.id} numColumns={two ? 2 : 1} ListHeaderComponent={head} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 28 }}
        columnWrapperStyle={two ? { gap: 14, paddingHorizontal: 20 } : undefined} ItemSeparatorComponent={() => <View style={{ height: two ? 22 : 20 }} />} refreshing={refreshing} onRefresh={refresh} initialNumToRender={8} windowSize={9}
        renderItem={({ item: p }) => (two ? <View style={{ flex: 1, maxWidth: '50%' }}><GridCard p={p} /></View> : (
          <View style={{ paddingHorizontal: 20 }}>
            <ProgramRow p={p} end={cmp ? <PickBox on={(compare || []).includes(p.id)} label={p.title} onPress={() => pick(p.id)} /> : undefined} />
          </View>
        ))}
        ListEmptyComponent={loading && !all.length ? <Loading /> : error && !all.length ? <Fail e={error} retry={reload} /> : <Empty icon="search" t={t('لا يوجد في هذا المستوى', 'Nothing at this level')} s={t('جرّب مستوى آخر في التخصص نفسه.', 'Try another level in the same specialty.')} btn={t('اعرض كل المستويات', 'Show every level')} onPress={() => setBrowse({ level: '' })} />}
      />
      {cmp ? (
        <Rw g={12} px={20} style={{ paddingVertical: 12, borderTopWidth: 1, borderColor: c.line, backgroundColor: c.bg }}>
          <F1><T f="b">{compare?.length ? t(`اخترت ${compare.length}`, `${compare.length} picked`) : t('لم تختر بعد', 'None picked yet')}</T></F1>
          <Btn t={t('قارن الآن', 'Compare now')} disabled={(compare?.length || 0) < 2} onPress={() => router.push('/compare' as any)} style={{ width: 190 }} />
        </Rw>
      ) : null}
      <Sheet open={sheet} onClose={() => setSheet(false)} foot={<Btn t={t(`اعرض ${programsOf(list.length, 'ar')}`, `Show ${programsOf(list.length, 'en')}`)} onPress={() => setSheet(false)} />}>
        <Rw style={{ justifyContent: 'space-between' }}><T v="h2">{t('تصفية البرامج', 'Filter')}</T><Link t={t('مسح', 'Clear')} onPress={() => setBrowse({ spec: '', sort: '' })} /></Rw>
        <T f="b" style={{ marginTop: 14, marginBottom: 10 }}>{t('الترتيب', 'Order')}</T>
        <Rw g={8} style={{ flexWrap: 'wrap' }}>{SORTS.map(([k, x]) => <Chip key={k} t={x} on={sort === k} onPress={() => setBrowse({ sort: k })} />)}</Rw>
        <T f="b" style={{ marginTop: 22, marginBottom: 10 }}>{t('التخصص', 'Specialty')}</T>
        <Rw g={8} style={{ flexWrap: 'wrap', paddingBottom: 8 }}>{Object.keys(SPEC).filter((k) => all.some((p) => p.key === k)).map((k) => <Chip key={k} t={specName(k, lang)} on={spec === k} onPress={() => setBrowse({ spec: spec === k ? '' : k })} />)}</Rw>
      </Sheet>
    </View>
  );
}
function PickBox({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) {
  const { c } = useTheme();
  return (
    <Tap onPress={onPress} accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: on }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 0 : 2, borderColor: c.ink3, backgroundColor: on ? c.br : 'transparent' }}>{on ? <Icon n="check" s={18} c="#fff" w={2.6} /> : null}</View>
    </Tap>
  );
}
