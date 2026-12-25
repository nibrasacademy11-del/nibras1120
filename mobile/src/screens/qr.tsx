import makeQr from 'qrcode-generator';
import { useMemo } from 'react';
import Svg, { Path } from 'react-native-svg';

export function Qr({ text, s = 150, c = '#2c030a' }: { text: string; s?: number; c?: string }) {
  const [n, d] = useMemo(() => {
    const q = makeQr(0, 'M');
    q.addData(text); q.make();
    const k = q.getModuleCount();
    let path = '';
    for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) if (q.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
    return [k, path] as const;
  }, [text]);
  return <Svg width={s} height={s} viewBox={`0 0 ${n} ${n}`}><Path d={d} fill={c} /></Svg>;
}
