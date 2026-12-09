// Loads data from the server for a screen, with pull-to-refresh and errors in the app's language.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, pickMessage } from './api';
import { useI18n } from './i18n';

export function useApi<T = any>(path: string | null) {
  const { lang } = useI18n();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!!path);
  const [refreshing, setRefreshing] = useState(false);
  const seq = useRef(0);

  const load = useCallback(async (asRefresh = false) => {
    if (!path) return;
    const my = ++seq.current;
    if (asRefresh) setRefreshing(true); else setLoading(true);
    try {
      const d = await api<T>(path);
      if (my === seq.current) { setData(d); setError(''); }
    } catch (e: any) {
      if (my === seq.current) setError(pickMessage(e?.message || '', lang));
    } finally {
      if (my === seq.current) { setLoading(false); setRefreshing(false); }
    }
  }, [path, lang]);

  useEffect(() => { load(false); }, [load]);

  return { data, error, loading, refreshing, reload: () => load(false), refresh: () => load(true) };
}
