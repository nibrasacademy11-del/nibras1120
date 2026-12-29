// Pieces the academy's screens share
import { router } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { Animated, Easing, Image, View } from 'react-native';
import { useAnimatedValue } from '@/kit/anim';
import { Btn, CoverBig, Edge, F1, Glyph, Icon, LEVEL, OX, PARTNERS, PHOTO, Pic, Rw, Shade, T, Tap, WEB, WINE, WINE_LOW, openProgram, specName, surf, useTheme, type IconName, type PhotoName } from '@/kit';
import { mediaUrl } from '@/lib/api';
import { seePrograms } from '@/lib/browse';
import { LV, type Program } from '@/lib/catalog';
import { count, norm } from '@/lib/format';
import { useI18n, type Lang } from '@/lib/i18n';
import { useQuery } from '@/lib/query';
import { useTalk } from './talk';

export const programsOf = (n: number, lang: Lang) => (lang === 'en' ? `${n} program${n === 1 ? '' : 's'}` : count(n, ['برنامج واحد', 'برنامجان', 'برامج', 'برنامجاً']));

export function SpecTile({ k, n, onPress, w }: { k: string; n?: number; onPress?: () => void; w?: number | `${number}%` }) {
  const { lang } = useI18n();
  const { c } = useTheme();
  return (
    <Tap onPress={onPress || (() => seePrograms({ spec: k }))} accessibilityLabel={specName(k, lang)} style={{ width: w }}>
      <View style={{ height: 86, borderRadius: 18, alignItems: 'center', justifyContent: 'center', ...surf(c) }}><Glyph k={k} s={30} c="brt" /></View>
      <T f="b" size={14} lh={21} center style={{ marginTop: 8 }}>{specName(k, lang)}</T>
      {n ? <T size={13} lh={18} c="ink3" center>{programsOf(n, lang)}</T> : null}
    </Tap>
  );
}
// three beside each other, however wide the phone is
export function SpecGrid({ items, onPress }: { items: { k: string; n?: number }[]; onPress?: (k: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6, rowGap: 20 }}>
      {items.map((x) => <View key={x.k} style={{ width: '33.33%', paddingHorizontal: 6 }}><SpecTile k={x.k} n={x.n} onPress={onPress ? () => onPress(x.k) : undefined} /></View>)}
    </View>
  );
}

export function GridCard({ p }: { p: Program }) {
  const { lang } = useI18n();
  return (
    <Tap onPress={() => openProgram(p)} accessibilityLabel={p.title}>
      <CoverBig p={p} h={132} r={16} />
      <T f="b" size={15} lh={23} lines={2} style={{ marginTop: 9 }}>{p.name}</T>
      <T v="xs" f="s" c="ink3">{LV[p.level].one[lang]}</T>
    </Tap>
  );
}
export function Grid({ children }: { children: ReactNode[] }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -7, rowGap: 22 }}>{children.map((x, i) => <View key={(x as any)?.key ?? i} style={{ width: '50%', paddingHorizontal: 7 }}>{x}</View>)}</View>;
}

// ---------------------------------------------------------------- articles
export type Article = { _id: string; slug: string; titleAr: string; titleEn?: string; excerptAr?: string; excerptEn?: string; image?: string; publishedAt?: string };
export const useArticles = (n = 50) => useQuery<{ items: Article[] }>(`/api/articles?limit=${n}`, { fresh: 600 });
const PICS: PhotoName[] = ['cert', 'hall', 'walk', 'team', 'desk', 'office'];
export const articlePic = (a: Article) => (a.image ? { uri: mediaUrl(a.image) } : PHOTO[PICS[[...a.slug].reduce((n, ch) => n + ch.charCodeAt(0), 0) % PICS.length]]);
export const openArticle = (a: Article) => router.push(`/article/${encodeURIComponent(a.slug)}` as any);
export const articleFind = (a: Article) => norm([a.titleAr, a.titleEn, a.excerptAr].join(' '));
export function ArticleRow({ a }: { a: Article }) {
  const { t } = useI18n();
  return (
    <Tap onPress={() => openArticle(a)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <Pic src={articlePic(a)} style={{ width: 112, height: 84, borderRadius: 14 }} />
      <F1><T f="b" size={15} lh={24} lines={2}>{t(a.titleAr, a.titleEn || a.titleAr)}</T><T v="xs" c="ink3" lines={1}>{t(a.excerptAr || '', a.excerptEn || a.excerptAr || '')}</T></F1>
    </Tap>
  );
}

// ---------------------------------------------------------------- the partners, always moving
const STEP = 116;
export function PartnersStrip() {
  const { t } = useI18n();
  const x = useAnimatedValue(0);
  const w = PARTNERS.length * STEP;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(x, { toValue: -w, duration: 46000, easing: Easing.linear, useNativeDriver: !WEB, isInteraction: false }));
    a.start();
    return () => a.stop();
  }, [x, w]);
  return (
    <Tap scale={1} onPress={() => router.push('/partners' as any)} accessibilityLabel={t('جهات الاعتماد والشراكة', 'Accreditation and partners')} style={{ overflow: 'hidden', height: 82, direction: 'ltr' }}>
      <Animated.View style={{ flexDirection: 'row', width: w * 2, paddingVertical: 2, transform: [{ translateX: x }] }}>
        {[0, 1].map((r) => PARTNERS.map((p) => <PartnerTile key={r + p.key} src={p.src} />))}
      </Animated.View>
    </Tap>
  );
}
export function PartnerTile({ src, w = 104, h = 78, end = 12 }: { src: number; w?: number | `${number}%`; h?: number; end?: number }) {
  return (
    <View style={{ width: w, height: h, marginRight: end, borderRadius: 14, borderWidth: 1.5, borderColor: '#eee2d8', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
      <Image source={src} resizeMode="contain" style={{ width: 76, height: 54 }} />
    </View>
  );
}

// ---------------------------------------------------------------- blocks with a photo above them
export function PhotoCard({ photo, pos, h = 196, children, onPress, fill = 'wine' }: { photo: PhotoName | { uri: string } | number; pos?: string; h?: number; children: ReactNode; onPress?: () => void; fill?: 'wine' | 'gold' }) {
  const paint = fill === 'gold' ? LEVEL.course.fill : WINE, top = fill === 'gold' ? LEVEL.course.top : OX;
  const inner = (
    <>
      <Pic src={typeof photo === 'string' ? PHOTO[photo] : photo} pos={pos} style={{ width: '100%', height: h }} />
      <View style={{ ...paint, padding: 18 }}><Edge c={top} a={fill === 'gold' ? '#cf9f52' : undefined} />{children}</View>
    </>
  );
  const st = { borderRadius: 22, overflow: 'hidden', backgroundColor: fill === 'gold' ? '#f1d49c' : WINE_LOW } as const;
  return onPress ? <Tap onPress={onPress} style={st}>{inner}</Tap> : <View style={st}>{inner}</View>;
}
export function PhotoHead({ photo, pos, h = 268, kicker, t, children }: { photo: PhotoName; pos?: string; h?: number; kicker?: string; t: string; children?: ReactNode }) {
  return (
    <View>
      <Pic src={PHOTO[photo]} pos={pos} style={{ width: '100%', height: h }} /><Shade />
      <View style={{ ...WINE, paddingTop: 16, paddingHorizontal: 20, paddingBottom: 22 }}>
        <Edge />
        {kicker ? <T v="sm" f="b" c="#f0d29a">{kicker}</T> : null}
        <T v="h1" c="#fff" accessibilityRole="header">{t}</T>
        {children}
      </View>
    </View>
  );
}
export function WaCard() {
  const { t } = useI18n();
  const talk = useTalk();
  return (
    <PhotoCard photo="talk" pos="50% 22%">
      <T v="h2" c="#fff">{t('محتار بين أكثر من برنامج؟', 'Torn between programs?')}</T>
      <T v="sm" c="#f3dfd6" style={{ marginTop: 2, marginBottom: 14 }}>{t('مستشار تعليمي يساعدك حسب خبرتك وهدفك.', 'An adviser helps you choose, by your experience and goal.')}</T>
      <Btn k="wh" glyph="wa" t={t('تحدّث معنا على واتساب', 'Talk to us on WhatsApp')} onPress={() => talk()} />
    </PhotoCard>
  );
}
export function FactRow({ icon, t, s }: { icon: IconName; t: string; s: string }) {
  const { c } = useTheme();
  return (
    <Rw g={14} style={{ minHeight: 64, paddingVertical: 9 }}>
      <View style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.rs }}><Icon n={icon} s={22} c="brt" /></View>
      <F1><T f="b" size={15.5} lh={24}>{t}</T><T size={13.5} lh={21.5} c="ink3">{s}</T></F1>
    </Rw>
  );
}
// A list with a gold square before each line, and one with large numbers
export function Ticks({ items }: { items: string[] }) {
  const { c } = useTheme();
  return <>{items.map((x, i) => <Rw key={i} g={14} style={{ alignItems: 'flex-start', paddingVertical: 5 }}><View style={{ width: 10, height: 10, marginTop: 9, backgroundColor: c.gold }} /><F1><T size={15.5} lh={27}>{x}</T></F1></Rw>)}</>;
}
export function Steps({ items }: { items: (string | [string, string])[] }) {
  const { c } = useTheme();
  return <>{items.map((x, i) => <Rw key={i} g={16} style={{ minHeight: 62, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderColor: c.line }}><T f="ds" size={22} lh={32} c="gk" center style={{ width: 30 }}>{i + 1}</T><F1><T f="b" size={16} lh={25}>{typeof x === 'string' ? x : x[0]}</T>{typeof x === 'string' ? null : <T size={13.5} lh={21} c="ink3">{x[1]}</T>}</F1></Rw>)}</>;
}
export const Lab = ({ t, first }: { t: string; first?: boolean }) => <T f="b" size={14} lh={22} c="ink3" accessibilityRole="header" style={{ marginTop: first ? 8 : 26, marginBottom: 2 }}>{t}</T>;
