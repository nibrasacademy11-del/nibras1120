// A person without a photo: the first letter of their name on a square of the brand's colours
import { View } from 'react-native';
import { T } from '@/kit';
import { initial } from '@/lib/format';

const INK: readonly (readonly [string, string])[] = [['#7c1027', '#f0d29a'], ['#f3d9a6', '#6b1022'], ['#f4d3cc', '#7c1027'], ['#3d1a26', '#f0d29a'], ['#ead9cb', '#4a1f2a']];
export function Avatar({ name, s = 44, r }: { name?: string | null; s?: number; r?: number }) {
  const n = String(name || '').trim();
  const [bg, fg] = INK[[...n].reduce((a, ch) => a + ch.charCodeAt(0), 0) % INK.length];
  return <View style={{ width: s, height: s, borderRadius: r ?? Math.round(s * 0.3), alignItems: 'center', justifyContent: 'center', backgroundColor: bg }}><T f="d" size={s * 0.42} lh={s * 0.62} c={fg} center>{initial(n)}</T></View>;
}
