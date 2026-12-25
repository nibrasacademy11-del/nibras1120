// The website's own terms, privacy and refund texts (lib/policies.json is taken from its pages)
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { F1, Page, Rw, Seg, T, useTheme } from '@/kit';
import { useI18n } from '@/lib/i18n';
import POLICIES from '@/lib/policies.json';

type K = 'terms' | 'privacy' | 'refund';
type Doc = { title: string; sub: string; updated: string; items: string[][] };
export default function Policy() {
  const first = useLocalSearchParams<{ k: string }>().k as K;
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const [k, setK] = useState<K>(first in POLICIES ? first : 'terms');
  const d = (POLICIES as Record<K, Record<'ar' | 'en', Doc>>)[k][lang];
  return (
    <Page t={t('الشروط والسياسات', 'Terms and policies')}>
      <Seg<K> at={k} onPick={setK} items={[{ k: 'terms', t: t('الشروط', 'Terms') }, { k: 'privacy', t: t('الخصوصية', 'Privacy') }, { k: 'refund', t: t('الاسترداد', 'Refunds') }]} style={{ marginTop: 4, marginBottom: 18 }} />
      <T v="h2">{d.title}</T><T c="ink2">{d.sub}</T><T v="sm" f="s" c="ink3">{d.updated}</T>
      {d.items.map(([h, x], i) => <Rw key={k + i} g={16} style={{ alignItems: 'flex-start', paddingVertical: 16, borderTopWidth: i ? 1 : 0, borderColor: c.line }}><T f="ds" size={21} lh={30} c="gn" style={{ width: 26 }}>{i + 1}</T><F1><T f="b" size={16} lh={26}>{h}</T><T c="ink2" lh={28} style={{ marginTop: 2 }}>{x}</T></F1></Rw>)}
    </Page>
  );
}
