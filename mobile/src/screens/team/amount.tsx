import { TextInput, View } from 'react-native';
import { F, Label, T, WEB, useLtrInput, useTheme } from '@/kit';
import { curName } from '@/lib/format';

// The amount, written large: the one number that must be right
export function AmountBox({ value, onChange, cur, label = 'المبلغ' }: { value: string; onChange: (v: string) => void; cur: string; label?: string }) {
  const { c } = useTheme();
  const asLtr = useLtrInput();
  return (
    <View>
      <Label t={label} need />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 76, borderRadius: 18, paddingHorizontal: 18, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.card }}>
        <TextInput value={value} onChangeText={(v) => onChange(v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" inputAccessoryViewButtonLabel="تم" placeholder="0" placeholderTextColor={c.ink3} accessibilityLabel={label} selectionColor={c.gold} cursorColor={c.brt} maxFontSizeMultiplier={1.2}
          style={[{ flex: 1, minWidth: 0, height: 70, fontFamily: F.d, fontSize: 32, color: c.ink }, asLtr, WEB ? ({ outlineStyle: 'none', direction: 'ltr' } as object) : { includeFontPadding: false }]} />
        <T f="b" c="ink2">{curName(cur)}</T>
      </View>
    </View>
  );
}
