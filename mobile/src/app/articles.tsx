// The academy's articles; each opens inside the app's browser sheet at its page on the site.
import { Pressable, StyleSheet, Text } from 'react-native';
import { Card, Empty, Loaded, Muted, Pill, Screen } from '@/components/nibras-ui';
import { ScreenHeader } from '@/components/screen-header';
import { Brand, Fonts, Space } from '@/constants/brand';
import { useI18n } from '@/lib/i18n';
import { useApi } from '@/lib/use-api';
import { openPublic } from '@/lib/web';

type Article = { _id: string; slug: string; titleAr: string; titleEn?: string; excerptAr?: string; excerptEn?: string; featured?: boolean; publishedAt?: string };

export default function Articles() {
  const { t, pick, fmtDay, lang, start } = useI18n();
  const state = useApi<{ items: Article[] }>('/api/articles?limit=50&page=1');
  return (
    <Screen onRefresh={state.refresh} refreshing={state.refreshing}>
      <ScreenHeader title={t('articles')} />
      <Loaded state={state}>
        {(d) => (d.items.length === 0 ? <Empty text={t('arNone')} /> : (
          <>
            {d.items.map((a) => (
              <Pressable key={a._id} onPress={() => openPublic(`${lang === 'en' ? '/en' : ''}/articles/${encodeURIComponent(a.slug)}`)} accessibilityRole="link">
                <Card style={{ gap: Space.xs }}>
                  {a.featured && <Pill tone="gold">★ {t('arFeatured')}</Pill>}
                  <Text style={[st.title, { textAlign: start }]}>{pick(a.titleAr, a.titleEn)}</Text>
                  {!!pick(a.excerptAr, a.excerptEn) && <Muted numberOfLines={3}>{pick(a.excerptAr, a.excerptEn)}</Muted>}
                  {!!a.publishedAt && <Text style={[st.date, { textAlign: start }]}>{fmtDay(a.publishedAt)}</Text>}
                </Card>
              </Pressable>
            ))}
          </>
        ))}
      </Loaded>
    </Screen>
  );
}

const st = StyleSheet.create({
  title: { fontFamily: Fonts.displaySemi, color: Brand.primaryDark, fontSize: 17, lineHeight: 26 },
  date: { fontFamily: Fonts.bodySemi, color: Brand.goldDark, fontSize: 12 },
});
