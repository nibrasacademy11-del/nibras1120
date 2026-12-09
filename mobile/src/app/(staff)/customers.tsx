// Customers: search by name, number or phone, and call or WhatsApp straight from the list.
// The server returns only the customers this account may see (own, team or all).
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ContactButtons } from '@/components/contact-buttons';
import { Empty, ErrorState, Loading, Muted, Pill, Title } from '@/components/nibras-ui';
import { Brand, Fonts, Radius, Space } from '@/constants/brand';
import { useI18n, type TKey } from '@/lib/i18n';
import { useApi } from '@/lib/use-api';

type Customer = {
  id: string;
  customerNo: string;
  nameAr: string;
  nameEn?: string;
  status: string;
  contact?: { phone?: string; whatsapp?: string; email?: string };
  programs?: { titleAr?: string }[];
};

const tone = (s: string) => (s === 'customer' ? 'ok' : s === 'interested' ? 'gold' : s === 'lost' ? 'danger' : 'muted') as 'ok' | 'gold' | 'danger' | 'muted';

export default function Customers() {
  const { t, pick, start, rtl } = useI18n();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  // wait a moment after the last key before searching
  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(id);
  }, [text]);
  const state = useApi<{ items: Customer[]; total: number }>(`/api/v2/customers?limit=50${q ? `&q=${encodeURIComponent(q)}` : ''}`);

  return (
    <SafeAreaView edges={['top']} style={[st.root, { direction: rtl ? 'rtl' : 'ltr' }]}>
      <View style={st.head}>
        <Title>{t('customers')}</Title>
        <View style={st.search}>
          <Ionicons name="search" size={18} color={Brand.muted} />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={t('search')}
            placeholderTextColor="#a99a91"
            style={[st.input, { textAlign: start }]}
            autoCorrect={false}
            returnKeyType="search"
          />
        </View>
      </View>
      {state.loading && !state.data ? <Loading /> : state.error && !state.data ? (
        <View style={{ padding: Space.lg }}><ErrorState message={state.error} onRetry={state.reload} /></View>
      ) : (
        <FlatList
          data={state.data?.items || []}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: Space.lg, gap: Space.sm, paddingBottom: Space.xxl }}
          refreshControl={<RefreshControl refreshing={state.refreshing} onRefresh={state.refresh} tintColor={Brand.primary} colors={[Brand.primary]} />}
          ListEmptyComponent={<Empty text={t('noCustomers')} />}
          ListHeaderComponent={state.data ? <Muted>{state.data.total} · {t('customers')}</Muted> : undefined}
          renderItem={({ item: c }) => (
            <View style={st.row}>
              <View style={st.avatar}><Text style={st.avatarT}>{(c.nameAr || '؟').trim().charAt(0)}</Text></View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[st.name, { textAlign: start }]} numberOfLines={1}>{pick(c.nameAr, c.nameEn)}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={st.no}>{c.customerNo}</Text>
                  <Pill tone={tone(c.status)}>{t(`status_${c.status}` as TKey)}</Pill>
                </View>
              </View>
              <ContactButtons phone={c.contact?.phone} whatsapp={c.contact?.whatsapp} />
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: Brand.ivory },
  head: { paddingHorizontal: Space.lg, paddingTop: Space.md, gap: Space.sm },
  search: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, backgroundColor: Brand.card, borderWidth: 1, borderColor: Brand.border, borderRadius: Radius.md, paddingHorizontal: Space.md },
  input: { flex: 1, paddingVertical: 12, fontFamily: Fonts.body, fontSize: 15, color: Brand.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.md, backgroundColor: Brand.card, borderWidth: 1, borderColor: Brand.border, borderRadius: Radius.lg, padding: Space.md },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: Brand.primaryLight, alignItems: 'center', justifyContent: 'center' },
  avatarT: { fontFamily: Fonts.display, color: Brand.primary, fontSize: 18 },
  name: { fontFamily: Fonts.bodySemi, color: Brand.ink, fontSize: 15.5 },
  no: { fontFamily: Fonts.bodyMedium, color: Brand.muted, fontSize: 12.5 },
});
