// The top of an inner screen: a back arrow (on the start side) and the title.
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Brand, Fonts, Space } from '@/constants/brand';
import { useI18n } from '@/lib/i18n';

export function ScreenHeader({ title, onBack }: { title: string; onBack?: () => void }) {
  const { rtl, start } = useI18n();
  const back = () => {
    if (onBack) return onBack();
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  return (
    <View style={st.row}>
      <Pressable onPress={back} accessibilityRole="button" accessibilityLabel="back" style={st.back} hitSlop={10}>
        <Ionicons name={rtl ? 'chevron-forward' : 'chevron-back'} size={24} color={Brand.primary} />
      </Pressable>
      <Text style={[st.title, { textAlign: start }]} numberOfLines={1}>{title}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Space.sm },
  back: { width: 38, height: 38, borderRadius: 19, backgroundColor: Brand.primaryLight, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontFamily: Fonts.display, color: Brand.primary, fontSize: 22, lineHeight: 32 },
});
