import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Body, Btn, Cl, Clock, Fail, Fly, Ib, Loading, Pic, Shade, T, Tag, useFly, useTheme } from '@/kit';
import { API_URL } from '@/lib/api';
import { seePrograms } from '@/lib/browse';
import { count, date } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useQuery } from '@/lib/query';
import { share } from '@/lib/share';
import { ArticleRow, Ticks, articlePic, type Article } from '@/screens/bits';
import { useTalk } from '@/screens/talk';

type Full = Article & { bodyAr?: string; bodyEn?: string };
// The body is plain text: a blank line starts a paragraph, "## " a heading, "- " a list
function Text({ body }: { body: string }) {
  return (
    <>
      {body.replace(/\r/g, '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).flatMap((block, i) => {
        const out: React.ReactNode[] = [];
        let lines: string[] = [], ticks: string[] = [];
        const flush = (k: string) => { if (lines.length) out.push(<T key={k + 'p'} size={16} lh={30}>{lines.join('\n')}</T>); if (ticks.length) out.push(<View key={k + 't'}><Ticks items={ticks} /></View>); lines = []; ticks = []; };
        block.split('\n').forEach((l, j) => {
          const h = /^#{1,3}\s+(.*)/.exec(l), li = /^[-•]\s+(.*)/.exec(l);
          if (h) { flush(`${i}.${j}`); out.push(<T key={`${i}.${j}h`} v="h2" style={{ marginTop: 10 }}>{h[1]}</T>); } else if (li) { if (lines.length) flush(`${i}.${j}`); ticks.push(li[1]); } else { if (ticks.length) flush(`${i}.${j}`); lines.push(l); }
        });
        flush(`${i}.z`);
        return out;
      })}
    </>
  );
}
export default function ArticlePage() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const { solid, onScroll } = useFly(200);
  const talk = useTalk();
  const q = useQuery<{ item: Full; more?: Article[] }>(`/api/articles/${encodeURIComponent(slug)}`, { fresh: 600 });
  const a = q.data?.item, more = q.data?.more || [];
  if (!a?.titleAr) return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: c.bg }}>{q.error ? <Fail e={q.error} retry={q.reload} /> : <Loading />}<Fly solid /></View>;
  const title = t(a.titleAr, a.titleEn || a.titleAr), body = t(a.bodyAr || '', a.bodyEn || a.bodyAr || ''), mins = Math.max(1, Math.round(body.split(/\s+/).length / 180));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Clock light={!solid} />
      <Body onScroll={onScroll}>
        <Pic src={articlePic(a)} pos="50% 40%" style={{ width: '100%', height: 272 }} /><Shade />
        <Cl g={14} style={{ paddingHorizontal: 20, paddingTop: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Tag k="go" t={t('مقال', 'Article')} /><T v="xs" f="s" c="ink3">{[a.publishedAt ? date(a.publishedAt, lang, { year: true }) : '', t(count(mins, ['دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة']), `${mins} min`)].filter(Boolean).join(' · ')}</T></View>
          <T v="h1" accessibilityRole="header">{title}</T>
          <Text body={body} />
          <Cl g={10} style={{ marginTop: 10 }}><Btn t={t('تصفّح البرامج', 'Browse the programs')} onPress={() => seePrograms()} /><Btn k="s" glyph="wa" t={t('اسأل مستشاراً تعليمياً', 'Ask an adviser')} onPress={() => talk()} /></Cl>
          {more.length ? <><T v="h2" style={{ marginTop: 18 }}>{t('اقرأ أيضاً', 'Read also')}</T>{more.slice(0, 3).map((x) => <ArticleRow key={x._id || x.slug} a={x} />)}</> : null}
        </Cl>
      </Body>
      <Fly solid={solid} t={title} right={(s) => <Ib n="share-2" s={21} kind={s ? undefined : 'o'} label={t('مشاركة', 'Share')} onPress={() => share(`${title}\n${API_URL}${lang === 'en' ? '/en' : ''}/articles/${encodeURIComponent(a.slug)}`)} />} />
    </View>
  );
}
