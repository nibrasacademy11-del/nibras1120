import { View } from 'react-native';
import { Rw, T, Tap, useTheme } from '@/kit';
import { num } from '@/lib/format';

// One point of a review: five squares, as many filled as the mark
export function Rate({ t, n, onPick }: { t: string; n: number; onPick?: (n: number) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ marginTop: 18 }}>
      <Rw style={{ justifyContent: 'space-between' }}><T f="b" style={{ flexShrink: 1 }}>{t}</T><T f="d" c={n ? 'ink' : 'ink3'}>{n ? `${num(n)} من 5` : 'لسه'}</T></Rw>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
        {[1, 2, 3, 4, 5].map((x) => { const box = { flex: 1, height: onPick ? 44 : 14, borderRadius: onPick ? 12 : 5, backgroundColor: x <= n ? c.br : c.fld }; return onPick ? <Tap key={x} onPress={() => onPick(x)} accessibilityLabel={`${t}: ${x} من 5`} accessibilityState={{ selected: x === n }} style={[box, { alignItems: 'center', justifyContent: 'center' }]}><T f="b" c={x <= n ? '#fff' : 'ink3'}>{num(x)}</T></Tap> : <View key={x} style={box} />; })}
      </View>
    </View>
  );
}
