import { useState } from 'react';
import { Cl, Empty, Find, Ib, Page, Pic, Q, T, Tap } from '@/kit';
import { norm } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { readJson, writeJson } from '@/lib/kv';
import { ArticleRow, Grid, PhotoCard, articleFind, articlePic, openArticle, useArticles } from '@/screens/bits';

export default function Blog() {
  const { t } = useI18n();
  const q = useArticles(50);
  const [find, setFind] = useState('');
  const [grid, setGrid] = useState(() => readJson('blog_grid', false));
  return (
    <Page t={t('المقالات', 'Articles')} right={<Ib n={grid ? 'list' : 'layout-grid'} s={21} label={grid ? t('عرض كقائمة', 'As a list') : t('عرض كشبكة', 'As a grid')} onPress={() => { setGrid(!grid); writeJson('blog_grid', !grid); }} />} refresh={{ refreshing: q.refreshing, refresh: q.refresh }}>
      <Find value={find} onChange={setFind} placeholder={t('ابحث في المقالات', 'Search the articles')} style={{ marginBottom: 18 }} />
      <Q q={q}>
        {(d) => {
          const n = norm(find), list = d.items.filter((a) => !n || articleFind(a).includes(n));
          if (!list.length) return <Empty icon="search" t={n ? t('لا توجد مقالات بهذا الاسم', 'No article by that name') : t('لا توجد مقالات بعد', 'No articles yet')} s={n ? t('جرّب كلمة أخرى.', 'Try another word.') : undefined} />;
          if (grid) return <Grid>{list.map((a) => <Tap key={a._id} onPress={() => openArticle(a)}><Pic src={articlePic(a)} style={{ width: '100%', height: 132, borderRadius: 16 }} /><T f="b" size={15} lh={23} lines={3} style={{ marginTop: 9 }}>{t(a.titleAr, a.titleEn || a.titleAr)}</T></Tap>)}</Grid>;
          const [top, ...rest] = list;
          return <><PhotoCard photo={articlePic(top) as any} h={190} onPress={() => openArticle(top)}><T v="h2" c="#fff">{t(top.titleAr, top.titleEn || top.titleAr)}</T>{top.excerptAr ? <T v="sm" c="#ecd9cf" lines={2}>{t(top.excerptAr, top.excerptEn || top.excerptAr)}</T> : null}</PhotoCard><Cl g={16} style={{ marginTop: 20 }}>{rest.map((a) => <ArticleRow key={a._id} a={a} />)}</Cl></>;
        }}
      </Q>
    </Page>
  );
}
