// How much room the floating bar takes at the bottom of a page. Only the pages inside the bar get it;
// every other page reads 0.
import { createContext, useContext } from 'react';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const BAR = { h: 66, r: 20, side: 14, dot: 50, up: 23 };
export const BarSpace = createContext(0);
export const useBarSpace = () => useContext(BarSpace);
// The iPhone's own line may sit just under the bar; Android's three buttons may not be covered
export function useBarBottom() {
  const { bottom } = useSafeAreaInsets();
  return Platform.OS === 'ios' ? Math.max(bottom - 10, 12) : bottom + 10;
}
