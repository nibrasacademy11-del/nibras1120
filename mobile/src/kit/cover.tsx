// A program's cover: the colour says the level, the shape says the specialty. A program with its
// own picture on the website shows that picture.
import { router } from 'expo-router';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { SELLS } from '@/lib/shop';
import { mediaUrl } from '@/lib/api';
import { LV, SPEC, type Level, type Program } from '@/lib/catalog';
import { count } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { toggleFav, useFavs } from '@/lib/saved';
import { Glyph, Pic, Rise } from './brand';
import { toast } from './sheet';
import { Ib, Price, Rw, T, Tap } from './ui';

export const COVER: Record<Level, readonly [string, string]> = { course: ['#f4e3bd', '#bd8a34'], diploma: ['#c8973e', '#5a020e'], master: ['#5a020e', '#dfb465'], phd: ['#1e0a0e', '#eac784'] };
type Coverable = Pick<Program, 'level' | 'key' | 'image'>;

export function Cover({ p, size = 92, r = 14 }: { p: Coverable; size?: number; r?: number }) {
  const [bg, fg] = COVER[p.level];
  return (
    <View style={{ width: size, height: size, borderRadius: r, overflow: 'hidden', backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      {p.image ? <Pic src={{ uri: mediaUrl(p.image) }} style={{ position: 'absolute', width: '100%', height: '100%' }} /> : <Glyph k={p.key} s={size / 2} c={fg} />}
    </View>
  );
}
export function CoverBig({ p, h = 150, r = 18, style }: { p: Coverable; h?: number; r?: number; style?: StyleProp<ViewStyle> }) {
  const [bg, fg] = COVER[p.level];
  return (
    <View style={[{ height: h, borderRadius: r, overflow: 'hidden', backgroundColor: bg }, style]}>
      {p.image ? <Pic src={{ uri: mediaUrl(p.image) }} style={{ position: 'absolute', width: '100%', height: '100%' }} /> : (
        <>
          <View style={{ position: 'absolute', end: -8, bottom: -h * 0.13 }}><Glyph k={p.key} h={h * 0.853} c={fg} /></View>
          <Rise w={h * 0.386} a={fg} b={fg} style={{ position: 'absolute', start: h * 0.107, top: h * 0.107 }} />
        </>
      )}
    </View>
  );
}
export function FavButton({ id, kind }: { id: string; kind?: 'o' }) {
  const { t } = useI18n();
  const on = useFavs().includes(id);
  return <Ib n="heart" kind={kind} on={on} label={t('حفظ في المفضلة', 'Save')} onPress={() => toast(toggleFav(id) ? t('حُفظ في المفضلة', 'Saved') : t('أُزيل من المفضلة', 'Removed'))} />;
}
export const openProgram = (p: Pick<Program, 'id'>) => router.push({ pathname: '/program/[id]', params: { id: p.id } } as any);

export function PriceOf({ p, size = 16 }: { p: Program; size?: number }) {
  if (!SELLS) return null;
  return (
    <Rw g={8}>
      <Price n={p.price} cur={p.currency} size={size} />
      {p.off > 0 && p.full > p.price ? <Price n={p.full} cur={p.currency} size={13} c="ink3" style={{ textDecorationLine: 'line-through' }} /> : null}
    </Rw>
  );
}
export const levelLine = (p: Program, lang: 'ar' | 'en') => `${LV[p.level].one[lang]} · ${p.duration}`;
export const levelCount = (n: number, l: Level, lang: 'ar' | 'en') => (lang === 'en' ? `${n} ${LV[l].en[n === 1 ? 0 : 1]}` : count(n, LV[l].u));

export function ProgramCard({ p, w = 232 }: { p: Program; w?: number }) {
  const { lang } = useI18n();
  return (
    <Tap onPress={() => openProgram(p)} accessibilityLabel={p.title} style={{ width: w }}>
      <CoverBig p={p} />
      <T v="xs" f="s" c="ink3" style={{ marginTop: 10 }}>{levelLine(p, lang)}</T>
      <T v="h3" lines={2} style={{ minHeight: 52 }}>{p.name}</T>
      <PriceOf p={p} />
    </Tap>
  );
}
export function ProgramRow({ p, end }: { p: Program; end?: React.ReactNode }) {
  const { lang } = useI18n();
  return (
    <Rw g={14}>
      <Tap onPress={() => openProgram(p)} accessibilityLabel={p.title} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Cover p={p} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <T v="h3" lines={2}>{p.name}</T>
          <T v="xs" f="s" c="ink3">{levelLine(p, lang)}</T>
          <PriceOf p={p} />
        </View>
      </Tap>
      {end === undefined ? <FavButton id={p.id} /> : end}
    </Rw>
  );
}
export const specName = (k: string, lang: 'ar' | 'en') => (SPEC[k] || SPEC.professional)[lang];
