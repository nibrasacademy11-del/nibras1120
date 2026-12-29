// Pieces of the learning side: a lecture's state in words, and the doors shown to visitors
import { router } from 'expo-router';
import { View } from 'react-native';
import { Body, Btn, Clock, Edge, F1, Icon, PHOTO, Pic, Rw, Shade, T, Tap, WINE, WINE_LOW, useTheme, type IconName, type PhotoName } from '@/kit';
import { near } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { stateAt } from '@/lib/lectures';
import { clock12, type MyLecture } from '@/lib/mine';

export const STATUS: Record<string, { ar: string; en: string }> = {
  active: { ar: 'الدراسة جارية', en: 'In progress' }, on_hold: { ar: 'متوقف مؤقتاً', en: 'On hold' }, completed: { ar: 'مكتمل', en: 'Completed' }, withdrawn: { ar: 'انسحاب', en: 'Withdrawn' }, cancelled: { ar: 'ملغى', en: 'Cancelled' },
};
export const isDone = (s: string) => s === 'completed';

export function Gate({ photo, pos, h, t: title, s, points }: { photo: PhotoName; pos: string; h: number; t: string; s: string; points?: [IconName, string][] }) {
  const { t } = useI18n();
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: points ? c.bg : WINE_LOW }}>
      <Clock light />
      <Body>
        <Pic src={PHOTO[photo]} pos={pos} style={{ width: '100%', height: h }} /><Shade />
        <View style={{ ...WINE, padding: 20, paddingBottom: 24 }}>
          <Edge />
          <T v="h1" c="#fff" accessibilityRole="header">{title}</T>
          <T c="#f3dfd6" style={{ marginTop: 2, marginBottom: 16 }}>{s}</T>
          <Btn k="g" t={t('تسجيل الدخول', 'Sign in')} onPress={() => router.push('/login')} />
          <Btn k="w" t={t('إنشاء حساب', 'Create an account')} onPress={() => router.push('/register')} style={{ marginTop: 10 }} />
        </View>
        {points ? <View style={{ paddingHorizontal: 20, paddingTop: 14 }}>{points.map(([ic, x]) => <Rw key={x} g={14} style={{ minHeight: 64 }}><View style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.rs }}><Icon n={ic} s={22} c="brt" /></View><F1><T f="b" size={15.5}>{x}</T></F1></Rw>)}</View> : null}
      </Body>
    </View>
  );
}

// One lecture in a list: what it is now, in a word
export function LectureLine({ l, now }: { l: MyLecture; now: number }) {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const st = stateAt(l, now), rec = l.recordings.length > 0, seen = l.entered || !!l.attended?.present;
  const [ic, bg, fg]: [IconName, string, string] = st === 'cancelled' ? ['x', c.fld2, c.ink3] : st === 'open' ? ['video', c.br, '#fff'] : st === 'upcoming' ? ['clock', c.fld2, c.ink2] : seen ? ['check', c.oks, c.ok] : rec ? ['play', c.gs, c.gk] : ['minimize-2', c.fld2, c.ink3];
  const word = st === 'cancelled' ? t('أُلغيت', 'Cancelled') : st === 'open' ? t('مفتوحة الآن', 'Open now') : st === 'upcoming' ? `${near(l.startsAt, lang)}، ${clock12(l.startsAt, lang)}` : rec ? t('مسجّلة', 'Recorded') : seen ? t('حضرتها', 'Attended') : t('انتهت', 'Ended');
  return (
    <Tap onPress={() => router.push(`/lecture/${l._id}` as any)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 14, backgroundColor: st === 'open' ? c.gs : 'transparent' }}>
      <View style={{ width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: bg }}><Icon n={ic} s={17} c={fg} /></View>
      <F1><T f="s" size={15} lh={24} lines={2} c={st === 'cancelled' ? 'ink3' : 'ink'} style={st === 'cancelled' ? { textDecorationLine: 'line-through' } : undefined}>{t(l.titleAr, l.titleEn || l.titleAr)}</T><T size={13} lh={19} f={st === 'open' ? 'b' : 'm'} c={st === 'open' ? 'gk' : 'ink3'}>{word}</T></F1>
      <Icon n="chevron-left" s={18} c="ink3" />
    </Tap>
  );
}
