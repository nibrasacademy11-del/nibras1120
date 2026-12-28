import { router } from 'expo-router';
import { View } from 'react-native';
import { Btn, CoverBig, Empty, Page, PriceOf, T, openProgram, useTheme } from '@/kit';
import { SELLS } from '@/lib/shop';
import { useBrowse } from '@/lib/browse';
import { LV, useCatalog, type Program } from '@/lib/catalog';
import { count } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import type { ReactNode } from 'react';

export default function Compare() {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const { byId } = useCatalog();
  const { compare } = useBrowse();
  const list = (compare || []).map((id) => byId.get(id)).filter((p): p is Program => !!p);
  if (!list.length) return <Page t={t('مقارنة البرامج', 'Compare programs')}><Empty icon="git-compare" t={t('اختر برنامجين للمقارنة', 'Choose two programs')} s={t('من صفحة البرامج اضغط «قارن»، ثم اختر البرامج.', 'On the Programs page press “Compare”, then choose the programs.')} btn={t('إلى البرامج', 'Go to programs')} onPress={() => router.replace('/programs')} /></Page>;
  const line = (title: string, f: (p: Program) => ReactNode) => (
    <View key={title}>
      <T f="b" size={13.5} c="ink3" style={{ marginTop: 18, marginBottom: 6, paddingTop: 14, borderTopWidth: 1, borderColor: c.line }}>{title}</T>
      <View style={{ flexDirection: 'row', gap: 14 }}>{list.map((p) => <View key={p.id} style={{ flex: 1, minWidth: 0 }}>{f(p)}</View>)}</View>
    </View>
  );
  const words = (a: string[]) => (a.length ? a.map((x, i) => <T key={i} v="sm" c="ink2" style={{ paddingVertical: 2 }}>{x}</T>) : <T v="sm" c="ink3">—</T>);
  return (
    <Page t={t('مقارنة البرامج', 'Compare programs')}>
      <View style={{ flexDirection: 'row', gap: 14 }}>{list.map((p) => <View key={p.id} style={{ flex: 1, minWidth: 0 }}><CoverBig p={p} h={112} r={16} /><T f="b" size={15.5} lh={24} style={{ marginTop: 10 }}>{p.name}</T></View>)}</View>
      {line(t('المستوى', 'Level'), (p) => <T f="s">{LV[p.level].one[lang]}</T>)}
      {SELLS ? line(t('الرسوم', 'Fee'), (p) => <PriceOf p={p} />) : null}
      {line(t('المدة', 'Length'), (p) => <T f="s">{p.duration}</T>)}
      {line(t('المحاور', 'Topics'), (p) => <>{p.topics.length ? <T f="b">{t(count(p.topics.length, ['محور واحد', 'محوران', 'محاور', 'محوراً']), `${p.topics.length} topics`)}</T> : null}{words(p.topics)}</>)}
      {line(t('لمن هذا البرنامج', 'Who it is for'), (p) => words(p.who))}
      <View style={{ flexDirection: 'row', gap: 14, marginTop: 20 }}>{list.map((p) => <View key={p.id} style={{ flex: 1 }}><Btn k="s" sm t={t('التفاصيل', 'Details')} onPress={() => openProgram(p)} /></View>)}</View>
    </Page>
  );
}
