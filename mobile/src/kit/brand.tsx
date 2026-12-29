// The drawn parts of the look: icons, the specialties' shapes, and the emblem of Nibras with the
// squares that rise from its book. The squares are the one ornament of the app: they show progress,
// and they cross from a block of colour into the picture above it.
import { Image, type ImageProps } from 'expo-image';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useI18n } from '@/lib/i18n';
import { GLYPHS, ICONS, type IconName } from './icon-data';
import { GOLD, OX, useTheme, type ColorKey } from './theme';

export type { IconName };
// Arrows are drawn for right-to-left; in English they turn the other way
const TURNS = new Set<string>(['chevron-right', 'chevron-left', 'arrow-left', 'reply']);

export function Icon({ n, s = 24, c, fill, w = 1.8 }: { n: IconName; s?: number; c?: string; fill?: boolean; w?: number }) {
  const { c: k } = useTheme();
  const { rtl } = useI18n();
  const color = c ? (k[c as ColorKey] ?? c) : k.ink;
  return (
    <Svg width={s} height={s} viewBox="0 0 24 24" fill="none" style={!rtl && TURNS.has(n) ? { transform: [{ scaleX: -1 }] } : undefined}>
      <Path d={ICONS[n]} stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill={fill ? color : 'none'} />
    </Svg>
  );
}

export function Glyph({ k, s = 24, h, c }: { k: string; s?: number; h?: number; c?: string }) {
  const { c: t } = useTheme();
  const g = GLYPHS[k] || GLYPHS.professional;
  const height = h ?? s;
  return (
    <Svg width={h ? (h * g[0]) / g[1] : s} height={height} viewBox={`0 0 ${g[0]} ${g[1]}`}>
      <Path d={g[2]} fill={c ? (t[c as ColorKey] ?? c) : t.ink} />
    </Svg>
  );
}

// the book and the person of the emblem, and its rising squares
export function Mark({ s = 34, onLight }: { s?: number; onLight?: boolean }) {
  const { isDark } = useTheme();
  const [book, sq, person, low] = onLight && !isDark ? [OX, '#cf9f52', '#2a1117', '#2a1117'] : ['#fff', GOLD, '#fff', 'rgba(255,255,255,.62)'];
  return (
    <Svg width={s} height={s * 0.72} viewBox="60 90 1130 670">
      <Path fill={book} d="M258 396C430 430 560 590 622 750 480 640 300 570 90 560ZM1000 408 1162 579C960 580 780 630 622 750 690 590 830 440 1000 408Z" />
      <Path fill={low} d="M168 587C300 600 440 650 558 721 400 670 250 655 64 691ZM1084 603l100 108C1010 665 840 680 690 723 800 655 940 610 1084 603Z" />
      <G fill={sq}>
        <Path d="M215 292C340 322 470 420 543 566 450 430 345 375 236 352ZM1037 309l-23 61C900 392 790 455 708 568 780 430 905 330 1037 309Z" />
        <Path d="M602 163h100v101H602zM703 115h50v50h-50zM816 98h36v36h-36zM858 149h37v37h-37zM951 176h48v47h-48zM739 215h25v25h-25zM801 235h51v50h-51zM887 282h24v24h-24z" />
      </G>
      <G fill={person}>
        <Path d="M426 323C510 355 580 430 627 510 680 430 750 360 833 331 740 420 650 560 623 735 600 580 530 430 426 323Z" />
        <Ellipse cx={630} cy={365} rx={55} ry={61} />
      </G>
    </Svg>
  );
}

// The squares alone, in the two colours of the emblem
export function Rise({ w = 58, a = GOLD, b = '#fff', style }: { w?: number; a?: string; b?: string; style?: StyleProp<ViewStyle> }) {
  const { rtl } = useI18n();
  return (
    <View pointerEvents="none" style={[{ transform: rtl ? undefined : [{ scaleX: -1 }] }, style]}>
      <Svg width={w} height={w * 0.524} viewBox="0 0 397 208">
        <Path fill={a} d="M0 65h100v100H0zM214 0h36v36h-36zM256 51h37v37h-37zM349 78h47v47h-47zM137 117h25v25h-25z" />
        <Path fill={b} d="M101 17h50v48h-50zM199 137h51v50h-51zM285 184h24v24h-24z" />
      </Svg>
    </View>
  );
}

// The squares that climb from a block into the picture above it: put it first inside the block
export function Edge({ w = 132, c = OX, a = GOLD, b = '#fff' }: { w?: number; c?: string; a?: string; b?: string }) {
  const { rtl } = useI18n();
  const h = (w * 88) / 132;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: -h + 0.5, end: 0, width: w, height: h, transform: rtl ? undefined : [{ scaleX: -1 }] }}>
      <Svg width={w} height={h} viewBox="0 0 132 88">
        <Path fill={c} d="M0 44h44v44H0zM44 66h22v22H44zM88 66h22v22H88z" />
        <Path fill={a} d="M44 22h22v22H44zM77 44h11v11H77zM110 33h16v16h-16z" />
        <Path fill={b} d="M0 11h16v16H0zM77 0h11v11H77z" />
      </Svg>
    </View>
  );
}

// Darkens the top of a photo so the clock and the buttons on it stay readable
export function Shade({ h = 130, o = 0.55 }: { h?: number; o?: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, start: 0, end: 0, height: h }}>
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 10 10">
        <Defs>
          <LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#1a0408" stopOpacity={o} />
            <Stop offset="1" stopColor="#1a0408" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="10" height="10" fill="url(#shade)" />
      </Svg>
    </View>
  );
}

const NAV: Record<string, [string, string]> = {
  home: ['M3.5 10.6 12 3.8l8.5 6.8V19a1.8 1.8 0 0 1-1.8 1.8H5.3A1.8 1.8 0 0 1 3.5 19z', 'M9.5 20.5v-6h5v6'],
  programs: ['M2.8 4.6h5.4A3.8 3.8 0 0 1 12 8.4v11.4a2.9 2.9 0 0 0-2.9-2.9H2.8zM21.2 4.6h-5.4A3.8 3.8 0 0 0 12 8.4v11.4a2.9 2.9 0 0 1 2.9-2.9h6.3z', 'M12 8.4v11.2'],
  learn: ['M2.6 9.4 12 5l9.4 4.4L12 13.8z', 'M6.3 11.4v5c0 1.5 2.6 2.7 5.7 2.7s5.7-1.2 5.7-2.7v-5M21.2 9.6v5.6'],
  groups: ['M20.5 5.5v9a2 2 0 0 1-2 2H10l-4.6 3.7v-3.7a2 2 0 0 1-1.9-2v-9a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2z', 'M8 8.4h8M8 11.9h5'],
  me: ['M12 11.6a4.1 4.1 0 1 0 0-8.2 4.1 4.1 0 0 0 0 8.2zM4.2 20.6a7.8 7.8 0 0 1 15.6 0z', ''],
};
// c is the icon's colour, back the colour under it
export function NavIcon({ k, on, s = 25, c: color, back }: { k: string; on: boolean; s?: number; c: string; back: string }) {
  const [a, b] = NAV[k] || NAV.home;
  return (
    <Svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <Path d={a} fill={on ? color : 'none'} />
      {b ? <Path d={b} stroke={on && k !== 'learn' ? back : color} /> : null}
    </Svg>
  );
}

export function Pic({ src, style, pos, ...p }: { src: ImageProps['source']; pos?: string; style?: ImageProps['style'] } & Omit<ImageProps, 'source' | 'style'>) {
  const at = pos?.split(' ');
  return <Image source={src} contentFit="cover" contentPosition={at ? { left: at[0] as any, top: at[1] as any } : undefined} transition={120} style={style} {...p} />;
}
