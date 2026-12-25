import { useEffect, useState } from 'react';
// The time, moving while the screen is open
export function useNow(every = 30000) {
  const [now, set] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => set(Date.now()), every); return () => clearInterval(t); }, [every]);
  return now;
}
