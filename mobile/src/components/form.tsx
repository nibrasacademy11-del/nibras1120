// Form fields in the Nibras look, following the language direction. Email, phone and passwords
// always read left to right.
import { StyleSheet, Text, TextInput, View, type KeyboardTypeOptions } from 'react-native';
import { Brand, Fonts, Radius, Space } from '@/constants/brand';
import { useI18n } from '@/lib/i18n';

export function Input({ label, value, onChangeText, ltr, secure, multiline, keyboardType, placeholder, hint, autoComplete, maxLength }: {
  label: string; value: string; onChangeText: (v: string) => void; ltr?: boolean; secure?: boolean; multiline?: boolean;
  keyboardType?: KeyboardTypeOptions; placeholder?: string; hint?: string; autoComplete?: 'email' | 'tel' | 'name' | 'password' | 'new-password' | 'off'; maxLength?: number;
}) {
  const { start, rtl } = useI18n();
  const dir = ltr ? 'ltr' : rtl ? 'rtl' : 'ltr';
  return (
    <View style={{ gap: 6 }}>
      <Text style={[st.label, { textAlign: start }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={secure}
        multiline={multiline}
        keyboardType={keyboardType}
        placeholder={placeholder}
        placeholderTextColor="#a99a91"
        autoCapitalize={ltr ? 'none' : 'sentences'}
        autoComplete={autoComplete}
        maxLength={maxLength}
        style={[st.input, multiline && st.multi, { textAlign: ltr ? 'left' : start, writingDirection: dir }]}
      />
      {!!hint && <Text style={[st.hint, { textAlign: start }]}>{hint}</Text>}
    </View>
  );
}

export function FormError({ text }: { text: string }) {
  const { start } = useI18n();
  if (!text) return null;
  return <Text style={[st.error, { textAlign: start }]}>{text}</Text>;
}

export function FormOk({ text }: { text: string }) {
  const { start } = useI18n();
  if (!text) return null;
  return <Text style={[st.ok, { textAlign: start }]}>{text}</Text>;
}

const st = StyleSheet.create({
  label: { fontFamily: Fonts.bodySemi, color: Brand.primaryDark, fontSize: 14 },
  input: { backgroundColor: Brand.card, borderWidth: 1, borderColor: Brand.border, borderRadius: Radius.md, paddingHorizontal: Space.lg, paddingVertical: 12, fontFamily: Fonts.body, fontSize: 16, color: Brand.ink },
  multi: { minHeight: 110, textAlignVertical: 'top' },
  hint: { fontFamily: Fonts.body, color: Brand.muted, fontSize: 12.5 },
  error: { fontFamily: Fonts.bodyMedium, color: Brand.danger, fontSize: 13.5 },
  ok: { fontFamily: Fonts.bodySemi, color: Brand.success, fontSize: 14 },
});
