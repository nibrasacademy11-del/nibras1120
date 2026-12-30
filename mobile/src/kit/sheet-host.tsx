// Where sheets are shown on an iPhone. An iPhone opens one window of its own at a time: a question
// asked from inside an open sheet, or a sheet opened while another is closing, would never appear. So
// there the sheets are drawn inside the app itself, over the pages, in the order they were opened, and
// the phone's own screens (photos, sharing, the browser) still come up above them.
// Android opens any number of windows and keeps its own (sheet.tsx).
import { Fragment, useSyncExternalStore, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

// EXPO_PUBLIC_SHEETS=inside shows the same thing in the browser build, to try it without an iPhone
export const INSIDE = Platform.OS === 'ios' || (Platform.OS === 'web' && process.env.EXPO_PUBLIC_SHEETS === 'inside');

type Item = { key: number; node: ReactNode };
let list: readonly Item[] = [], last = 0;
const ears = new Set<() => void>();
const set = (x: readonly Item[]) => { list = x; ears.forEach((f) => f()); };
const listen = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };
const now = () => list;

export const sheetKey = () => ++last;
// The newest one opened goes on top; one that is already there keeps its place
export function putSheet(key: number, node: ReactNode) {
  set(list.some((x) => x.key === key) ? list.map((x) => (x.key === key ? { key, node } : x)) : [...list, { key, node }]);
}
export function dropSheet(key: number) { if (list.some((x) => x.key === key)) set(list.filter((x) => x.key !== key)); }

export function SheetHost() {
  const items = useSyncExternalStore(listen, now, now);
  if (!items.length) return null;
  return (
    <View accessibilityViewIsModal style={{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 }}>
      {items.map((x) => <Fragment key={x.key}><View style={{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0 }}>{x.node}</View></Fragment>)}
    </View>
  );
}
