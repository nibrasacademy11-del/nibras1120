// The academy's programs by type (courses, diplomas, master's, PhD). No prices or purchase in the
// app (store rules): a program page offers a free consultation request instead.
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, Empty, Loaded, Muted, Row } from '@/components/nibras-ui';
import { Brand, Fonts, Radius, Space } from '@/constants/brand';
import { useI18n, type TKey } from '@/lib/i18n';
import { useApi } from '@/lib/use-api';

export type Program = { _id: string; slug: string; titleAr: string; titleEn?: string; type: string; specialty?: string; duration?: string; durationEn?: string; deliveryMethod?: string; image?: string };

const TYPES: [string, TKey][] = [['diploma', 'tpDiploma'], ['master', 'tpMaster'], ['course', 'tpCourse'], ['phd', 'tpPhd']];

export function Catalog() {
  const { t, pick, start } = useI18n();
  const [type, setType] = useState('diploma');
  const state = useApi<{ courses: Program[] }>(`/api/courses?type=${type}&status=available&limit=100`);
  return (
    <View style={{ gap: Space.md }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Space.sm }}>
        {TYPES.map(([k, key]) => (
          <Pressable key={k} onPress={() => setType(k)} style={[st.chip, type === k && st.chipOn]} accessibilityRole="button" accessibilityState={{ selected: type === k }}>
            <Text style={[st.chipT, type === k && st.chipTOn]}>{t(key)}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Loaded state={state}>
        {(d) => (d.courses.length === 0 ? <Empty text={t('ctNone')} /> : (
          <View style={{ gap: Space.sm }}>
            {d.courses.map((p) => (
              <Pressable key={p._id} onPress={() => router.push({ pathname: '/program/[slug]', params: { slug: p.slug } })} accessibilityRole="button">
                <Card style={{ gap: 4 }}>
                  <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <Text style={[st.title, { textAlign: start, flex: 1 }]}>{pick(p.titleAr, p.titleEn)}</Text>
                    <Ionicons name="chevron-back" size={18} color={Brand.gold} style={{ transform: [{ scaleX: start === 'right' ? 1 : -1 }] }} />
                  </Row>
                  {!!p.specialty && <Muted>{p.specialty}</Muted>}
                  {!!(p.duration || p.durationEn) && <Muted>{pick(p.duration, p.durationEn)} · {p.deliveryMethod}</Muted>}
                </Card>
              </Pressable>
            ))}
          </View>
        ))}
      </Loaded>
    </View>
  );
}

const st = StyleSheet.create({
  chip: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: Radius.pill, borderWidth: 1, borderColor: Brand.border, backgroundColor: Brand.card },
  chipOn: { backgroundColor: Brand.primary, borderColor: Brand.primary },
  chipT: { fontFamily: Fonts.bodySemi, color: Brand.primary, fontSize: 14 },
  chipTOn: { color: Brand.white },
  title: { fontFamily: Fonts.displaySemi, color: Brand.primaryDark, fontSize: 16.5, lineHeight: 25 },
});
