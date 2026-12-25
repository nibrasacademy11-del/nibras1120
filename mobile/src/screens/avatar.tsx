// A person without a photo: the first letter of their name on a square of the brand's colours
import { View } from 'react-native';
import { T } from '@/kit';
import { initial } from '@/lib/format';

const INK: readonly (readonly [string, string])[] = [['#5a020e', '#eac784'], ['#c8973e', '#2c030a'], ['#f4e3bd', '#5a020e'], ['#1e0a0e', '#eac784'], ['#e2d3bd', '#3a2025']];
export function Avatar({ name, s = 44, r }: { name?: string | null; s?: number; r?: number }) {
  const n = String(name || '').trim();
  const [bg, fg] = INK[[...n].reduce((a, ch) => a + ch.charCodeAt(0), 0) % INK.length];
  return <View style={{ width: s, height: s, borderRadius: r ?? Math.round(s * 0.3), alignItems: 'center', justifyContent: 'center', backgroundColor: bg }}><T f="d" size={s * 0.42} lh={s * 0.62} c={fg} center>{initial(n)}</T></View>;
}
