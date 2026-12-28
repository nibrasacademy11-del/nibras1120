// The academy's home for a visitor, or a customer with no program yet
import { router } from 'expo-router';
import { View } from 'react-native';
import { Body, Clock, Edge, F1, Fly, Hs, Ib, Icon, Mark, OX, PARTNERS, PHOTO, Pic, ProgramCard, Rw, Sec, Shade, T, Tap, levelCount, useFly, useTheme, type IconName } from '@/kit';
import { SELLS } from '@/lib/shop';
import { seePrograms, setGoal } from '@/lib/browse';
import { LEVELS, LV, specsOf, useCatalog, type Level } from '@/lib/catalog';
import { ltr } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useMyAlerts } from '@/lib/mine';
import { useQuery } from '@/lib/query';
import { useCart } from '@/lib/saved';
import { useSession } from '@/lib/session';
import { ArticleRow, PartnersStrip, SpecTile, WaCard, useArticles } from './bits';

const LEVEL_BG: Record<Level, readonly [string, string]> = { course: ['#f4e3bd', '#2c030a'], diploma: ['#c8973e', '#2c030a'], master: ['#5a020e', '#fff'], phd: ['#1e0a0e', '#eac784'] };
const goal = (level: Level) => { setGoal(level); router.push('/find' as any); };

export function HomeVisitor() {
  const { t, lang } = useI18n();
  const { c, isDark } = useTheme();
  const { me } = useSession();
  const { all, refreshing, refresh } = useCatalog();
  const site = useQuery<{ stats?: { value: number; suffix?: string }[] }>('/api/site', { fresh: 3600 });
  const articles = useArticles(6);
  const alerts = useMyAlerts();
  const cart = useCart();
  const { solid, onScroll } = useFly(250);
  const specs = specsOf(all);
  const picked = (all.some((p) => p.featured) ? all.filter((p) => p.featured) : LEVELS.flatMap((l) => all.filter((p) => p.level === l).slice(0, 2))).slice(0, 8);
  const st = (i: number, or: number) => { const s = site.data?.stats?.[i]; return `${s?.value ?? or}${s?.suffix ?? '+'}`; };
  const facts: [string, string][] = [[st(0, 500), t('متدرب وخريج', 'trainees and graduates')], [String(all.length || 78), t('برنامجاً مهنياً', 'professional programs')], [st(1, 26), t('مدرباً وخبيراً', 'trainers and experts')], [String(specs.length || 21), t('تخصصاً', 'specialties')]];
  const serv: [IconName, string, string][] = [['shield-check', t('تحقّق من شهادة', 'Check a certificate'), '/verify'], ['building-2', t('تدريب الشركات', 'Company training'), '/business'], ['calendar-check', t('جلسة إرشادية', 'Guidance session'), '/session'], ['gift', t('المنح المدعومة', 'Supported grants'), '/grants']];
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Clock light={!solid} />
      <Body onScroll={onScroll} refresh={{ refreshing, refresh }}>
        <Pic src={PHOTO.hall} pos="30% 40%" style={{ width: '100%', height: 352 }} /><Shade />
        <View style={{ backgroundColor: OX, paddingTop: 20, paddingHorizontal: 20, paddingBottom: 24 }}>
          <Edge />
          <T v="h1" c="#fff" accessibilityRole="header">{t('نبني الكفاءات... ونصنع أثراً يمتد إلى المستقبل', 'We build capable people, and an effect that lasts')}</T>
          <Tap onPress={() => router.push('/search' as any)} accessibilityLabel={t('ابحث عن برنامج أو تخصص', 'Search for a program or a specialty')} style={{ flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 56, marginTop: 16, paddingHorizontal: 18, borderRadius: 16, backgroundColor: '#fff' }}>
            <Icon n="search" s={21} c={OX} /><T f="m" size={15.5} c="#6d5d60">{t('ابحث عن برنامج أو تخصص', 'Search for a program or a specialty')}</T>
          </Tap>
        </View>

        <Sec t={t('اختر مستواك', 'Choose your level')} more={t('كل البرامج', 'All programs')} onMore={() => seePrograms()} />
        <Hs>
          {LEVELS.map((l) => (
            <Tap key={l} onPress={() => seePrograms({ level: l })} accessibilityLabel={LV[l].all[lang]} style={{ width: 148, borderRadius: 20, overflow: 'hidden', backgroundColor: LEVEL_BG[l][0] }}>
              <Pic src={PHOTO[LV[l].pic]} pos={LV[l].pos} style={{ width: 148, height: 142 }} />
              <View style={{ paddingTop: 11, paddingHorizontal: 14, paddingBottom: 13 }}><T f="d" size={17} lh={25} c={LEVEL_BG[l][1]}>{LV[l].many[lang]}</T><T f="s" size={13.5} lh={20} c={LEVEL_BG[l][1]}>{levelCount(all.filter((p) => p.level === l).length, l, lang)}</T></View>
            </Tap>
          ))}
        </Hs>

        <View style={{ marginTop: 38, paddingTop: 30, paddingBottom: 12, paddingHorizontal: 20, backgroundColor: isDark ? '#3d0610' : OX }}>
          <T v="h1" size={23} lh={34} c="#fff" accessibilityRole="header">{t('ما هدفك من التدريب؟', 'What do you want from training?')}</T>
          <T c="#ecd9cf" style={{ marginTop: 2, marginBottom: 18 }}>{t('سؤالان فقط، ونرشّح لك البرنامج الأنسب.', 'Two questions, and we suggest the right program.')}</T>
          {LEVELS.map((l) => (
            <Tap key={l} onPress={() => goal(l)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, borderTopWidth: 1, borderColor: 'rgba(255,255,255,.17)' }}>
              <F1><T f="b" size={16.5} c="#fff">{LV[l].goal[lang]}</T></F1><T f="s" size={13.5} c="#eac784">{LV[l].many[lang]}</T><Icon n="arrow-left" s={20} c="#fff" />
            </Tap>
          ))}
        </View>

        <Sec t={t('برامج مختارة', 'Picked programs')} more={t('الكل', 'All')} onMore={() => seePrograms()} />
        <Hs g={14}>{picked.map((p) => <ProgramCard key={p.id} p={p} />)}</Hs>

        <Sec t={t('التخصصات', 'Specialties')} more={`${t('الكل', 'All')} ${specs.length || ''}`} onMore={() => router.push('/specs' as any)} />
        <Hs>{specs.slice(0, 9).map((s) => <SpecTile key={s.k} k={s.k} n={s.n} w={104} />)}</Hs>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 20, marginTop: 40, rowGap: 22 }}>
          {facts.map(([n, x]) => <View key={x} style={{ width: '50%' }}><T f="d" size={40} lh={50} c="brt">{ltr(n)}</T><T f="s" c="ink2">{x}</T></View>)}
        </View>

        <Sec t={t('جهات الاعتماد والشراكة', 'Accreditation and partners')} more={t(`${PARTNERS.length} جهة`, `${PARTNERS.length} bodies`)} onMore={() => router.push('/partners' as any)} />
        <PartnersStrip />

        <Sec t={t('خدمات نبراس', 'Nibras services')} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 14, rowGap: 12 }}>
          {serv.map(([ic, x, to]) => (
            <View key={to} style={{ width: '50%', paddingHorizontal: 6 }}>
              <Tap onPress={() => router.push(to as any)} style={{ height: 112, padding: 16, borderRadius: 18, justifyContent: 'space-between', backgroundColor: c.fld }}><Icon n={ic} s={26} c="brt" /><T f="b" size={15.5}>{x}</T></Tap>
            </View>
          ))}
        </View>

        {articles.data?.items.length ? (
          <>
            <Sec t={t('من المقالات', 'From the articles')} more={t('الكل', 'All')} onMore={() => router.push('/blog' as any)} />
            <View style={{ paddingHorizontal: 20, gap: 14 }}>{articles.data.items.slice(0, 2).map((a) => <ArticleRow key={a._id} a={a} />)}</View>
          </>
        ) : null}
        <View style={{ paddingHorizontal: 20, marginTop: 36 }}><WaCard /></View>
      </Body>
      <Fly
        solid={solid}
        left={<Rw g={10}><Mark s={40} onLight={solid} /><T f="d" size={20} lh={30} c={solid ? 'ink' : '#fff'}>{t('نبراس', 'Nibras')}</T></Rw>}
        right={(s) => (
          <>
            {SELLS ? <Ib n="shopping-bag" s={21} kind={s ? undefined : 'o'} badge={cart.length} label={t('السلة', 'Cart')} onPress={() => router.push('/cart' as any)} /> : null}
            {me ? <Ib n="bell" s={21} kind={s ? undefined : 'o'} badge={alerts.data?.unread} label={t('الإشعارات', 'Alerts')} onPress={() => router.push('/notes' as any)} /> : null}
          </>
        )}
      />
    </View>
  );
}
