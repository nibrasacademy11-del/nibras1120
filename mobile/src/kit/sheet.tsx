// What rises from the bottom of the screen (choices, short forms), the short messages that say a
// thing was done, and the question asked before something that cannot be taken back.
import * as Haptics from 'expo-haptics';
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, Easing, Keyboard, KeyboardAvoidingView, Modal, PanResponder, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useAnimatedValue } from './anim';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { I18nCtx, sideOf, useI18n } from '@/lib/i18n';
import { dropSheet, INSIDE, putSheet, sheetKey } from './sheet-host';
import { Btn, Cl, F1, Ib, Rw, T, WEB } from './ui';
import { ThemeCtx, useTheme } from './theme';

export const buzz = (kind: 'ok' | 'bad' | 'tap' = 'tap') => {
  if (WEB) return;
  const p = kind === 'tap' ? Haptics.selectionAsync() : Haptics.notificationAsync(kind === 'ok' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error);
  p.catch(() => {});
};

// The two ways a sheet reaches the screen: a window of its own, or a place inside the app (sheet-host.tsx).
// The place is outside the page that opened it, so the page's language and colours are taken along.
function Shown({ on, onClose, children }: { on: boolean; onClose: () => void; children: ReactNode }) {
  if (!INSIDE) return <Modal visible={on} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>{children}</Modal>;
  return on ? <Inside>{children}</Inside> : null;
}
function Inside({ children }: { children: ReactNode }) {
  const words = useI18n(), look = useTheme();
  const [key] = useState(sheetKey);
  // the keyboard of the page below goes down, as it does under a window
  useLayoutEffect(() => { Keyboard.dismiss(); return () => dropSheet(key); }, [key]);
  useLayoutEffect(() => { putSheet(key, <ThemeCtx.Provider value={look}><I18nCtx.Provider value={words}>{children}</I18nCtx.Provider></ThemeCtx.Provider>); });
  return null;
}

export function Sheet({ open, onClose, t, s, children, foot, full }: { open: boolean; onClose: () => void; t?: string; s?: string; children?: ReactNode; foot?: ReactNode; full?: boolean }) {
  const { c } = useTheme();
  const { rtl, t: w } = useI18n();
  // It stays on the screen until its way down is over. Never set while drawing: React then drops the change
  const [gone, setGone] = useState(!open);
  const mounted = open || !gone;
  const y = useAnimatedValue(0), pulled = useAnimatedValue(0);
  const { height } = useWindowDimensions();
  const b = useSafeAreaInsets().bottom;

  useEffect(() => {
    if (!open && gone) return undefined;
    const a = Animated.timing(y, { toValue: open ? 1 : 0, duration: open ? 280 : 190, easing: open ? Easing.out(Easing.cubic) : Easing.in(Easing.quad), useNativeDriver: !WEB });
    a.start(({ finished }) => { if (open) setGone(false); else if (finished) setGone(true); });
    return () => a.stop();
  }, [open, gone, y]);

  // Pulled down by its head to close it, the way an iPhone's own sheets do
  useEffect(() => { if (open) pulled.setValue(0); }, [open, pulled]);
  const pull = useMemo(() => (INSIDE ? PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && g.dy > Math.abs(g.dx),
    onPanResponderMove: (_, g) => pulled.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => { if (g.dy > 90 || g.vy > 0.9) onClose(); else Animated.spring(pulled, { toValue: 0, bounciness: 0, useNativeDriver: !WEB }).start(); },
    onPanResponderTerminate: () => { Animated.spring(pulled, { toValue: 0, bounciness: 0, useNativeDriver: !WEB }).start(); },
  }).panHandlers : {}), [onClose, pulled]);

  return (
    <Shown on={mounted} onClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end', direction: sideOf(rtl) }}>
        <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, opacity: y, backgroundColor: 'rgba(26,4,8,.56)' }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel={w('إغلاق', 'Close')} />
        </Animated.View>
        <Animated.View accessibilityViewIsModal style={{ maxHeight: height * (full ? 0.94 : 0.88), backgroundColor: c.bg, borderTopStartRadius: 26, borderTopEndRadius: 26, transform: [{ translateY: Animated.add(y.interpolate({ inputRange: [0, 1], outputRange: [height * 0.7, 0] }), pulled) }] }}>
          <View {...pull}>
          <View style={{ width: 40, height: 5, alignSelf: 'center', marginTop: 12, marginBottom: t ? 0 : INSIDE ? 6 : 0, backgroundColor: c.fld2 }} />
          {t ? (
            <Rw g={10} style={{ paddingStart: 20, paddingEnd: 12, marginTop: 6, minHeight: 48 }}>
              <F1><T v="h2" lines={2}>{t}</T></F1>
              <Ib n="x" label={w('إغلاق', 'Close')} onPress={onClose} />
            </Rw>
          ) : null}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: t ? 2 : 14, paddingBottom: foot ? 12 : Math.max(b, 14) + 10 }} style={{ flexGrow: 0 }}>
            {s ? <T v="sm" c="ink2" style={{ marginBottom: 14 }}>{s}</T> : null}
            {children}
          </ScrollView>
          {foot ? <Cl g={10} px={20} style={{ paddingTop: 12, paddingBottom: Math.max(b, 14) + 6, borderTopWidth: 1, borderColor: c.line }}>{foot}</Cl> : null}
        </Animated.View>
        {mounted && !INSIDE ? <Toaster /> : null}
      </KeyboardAvoidingView>
    </Shown>
  );
}

// ---------------------------------------------------------------- "done" messages
type Msg = { id: number; t: string; bad?: boolean };
const ears = new Set<(m: Msg) => void>();
let last = 0;
export function toast(t: string, bad = false) {
  if (!t) return;
  buzz(bad ? 'bad' : 'ok');
  const m = { id: ++last, t, bad };
  ears.forEach((f) => f(m));
}
export function Toaster({ up = 96 }: { up?: number }) {
  const [m, set] = useState<Msg | null>(null);
  const o = useAnimatedValue(0);
  const b = useSafeAreaInsets().bottom;
  useEffect(() => { ears.add(set); return () => { ears.delete(set); }; }, []);
  useEffect(() => {
    if (!m) return undefined;
    const a = Animated.sequence([
      Animated.timing(o, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: !WEB }),
      Animated.delay(m.bad ? 4200 : 2600),
      Animated.timing(o, { toValue: 0, duration: 200, useNativeDriver: !WEB }),
    ]);
    a.start(({ finished }) => { if (finished) set(null); });
    return () => a.stop();
  }, [m, o]);
  if (!m) return null;
  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" accessibilityRole="alert"
      style={{ position: 'absolute', bottom: b + up, start: 16, end: 16, flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 52, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 15, backgroundColor: '#34151f', opacity: o, transform: [{ translateY: o.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }}>
      <View style={{ width: 12, height: 12, backgroundColor: m.bad ? '#ffa593' : '#f0d29a' }} />
      <F1><T f="b" size={15} lh={23} c="#fff">{m.t}</T></F1>
    </Animated.View>
  );
}

// ---------------------------------------------------------------- "are you sure?"
type Question = { t: string; s?: string; yes: string; no?: string; bad?: boolean };
let put: ((q: (Question & { done: (v: boolean) => void }) | null) => void) | null = null;
export const ask = (q: Question) => new Promise<boolean>((done) => (put ? put({ ...q, done }) : done(false)));
export function Asker() {
  const { t } = useI18n();
  const [q, set] = useState<(Question & { done: (v: boolean) => void }) | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { put = (x) => { set(x); setOpen(!!x); }; return () => { put = null; }; }, []);
  const end = (v: boolean) => { setOpen(false); q?.done(v); };
  return (
    <Sheet open={open} onClose={() => end(false)} t={q?.t} s={q?.s}>
      <Cl g={10} style={{ marginTop: 6 }}>
        <Btn t={q?.yes || ''} k={q?.bad ? 'r' : 'p'} onPress={() => end(true)} />
        <Btn t={q?.no || t('رجوع', 'Go back')} k="s" onPress={() => end(false)} />
      </Cl>
    </Sheet>
  );
}
