// The bell's page: for customers and for the team
import { useMemo } from 'react';
import { View } from 'react-native';
import { Empty, Fail, Link, Loading, Sqi, T, Tap, toast, useTheme, type IconName, type SqKind } from '@/kit';
import { api, errorText } from '@/lib/api';
import type { Alert } from '@/lib/alerts';
import { ago, dayKey, todayKey } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { openLink } from '@/lib/links';
import { tidy } from '@/lib/timeline';
import type { useQuery } from '@/lib/query';
import { Lab } from './bits';

const LOOK: [RegExp, IconName, SqKind][] = [
  [/^offer/, 'tag', 'go'], [/^news/, 'megaphone', 'br'], [/^rating/, 'star', 'go'], [/^customer_note/, 'message-circle-warning', 'go'], [/^receipt_rejected/, 'receipt-text', 'bad'], [/^enrolled/, 'graduation-cap', 'ok'], [/^charge|^expense|^advance/, 'briefcase', 'go'], [/^employee/, 'users-round', ''], [/^recording/, 'video', 'br'],
  [/^customer_|^new_|^transferred/, 'user-round-plus', 'br'], [/^website_order/, 'shopping-bag', 'br'], [/^website_message/, 'mail', 'go'], [/^transfer_receipt/, 'receipt-text', 'go'],
  [/^task/, 'list-checks', 'br'], [/^follow_up/, 'phone', 'go'], [/^access/, 'lock-keyhole', 'go'], [/^complaint/, 'message-circle-warning', 'bad'], [/^profile_request/, 'contact', ''],
  [/^payment_(rejected|overdue)/, 'clock', 'bad'], [/^payment/, 'credit-card', 'go'], [/^finance/, 'briefcase', 'go'], [/^commission|^payroll/, 'briefcase', 'ok'], [/^enrollment|^module/, 'book-open', ''],
  [/^certificate/, 'award', 'ok'], [/^attendance/, 'calendar-check', ''], [/^leave/, 'calendar-heart', 'go'], [/^review/, 'star', 'go'], [/^team|^invitation/, 'users-round', ''], [/^backup/, 'shield', 'bad'],
  [/^group_report/, 'message-circle-warning', 'bad'], [/^group/, 'messages-square', ''], [/^lecture/, 'video', 'br'],
] as any;
type Answer = ReturnType<typeof useQuery<{ items: Alert[]; unread: number }>>;
export const readPath = (staff: boolean) => (staff ? '/api/v2/notifications/read' : '/api/v2/me/notifications/read');

export function useReadAlerts(q: Answer, staff: boolean) {
  const { lang } = useI18n();
  return async (ids?: string[]) => {
    if (!q.data) return;
    const hit = (a: Alert) => !a.readAt && (!ids || ids.includes(a._id));
    const n = q.data.items.filter(hit).length;
    if (!n && ids) return;
    q.set({ items: q.data.items.map((a) => (hit(a) ? { ...a, readAt: new Date().toISOString() } : a)), unread: ids ? Math.max(0, q.data.unread - n) : 0 });
    try { await api(readPath(staff), { method: 'POST', body: ids ? { ids } : {} }); } catch (e) { toast(errorText(e, lang), true); q.reload(); }
  };
}
export function AlertsList({ q, staff }: { q: Answer; staff: boolean }) {
  const { t, lang } = useI18n();
  const { c } = useTheme();
  const read = useReadAlerts(q, staff);
  const parts = useMemo(() => {
    const all = q.data?.items || [], today = todayKey();
    return ([[t('اليوم', 'Today'), all.filter((a) => dayKey(a.createdAt) === today)], [t('سابقاً', 'Earlier'), all.filter((a) => dayKey(a.createdAt) !== today)]] as [string, Alert[]][]).filter(([, l]) => l.length);
  }, [q.data, t]);
  if (!q.data) return q.error ? <Fail e={q.error} retry={q.reload} /> : <Loading />;
  if (!parts.length) return <Empty icon="bell" t={t('لا توجد إشعارات', 'No alerts')} s={staff ? 'أول ما يحصل حاجة تخصك هتلاقيها هنا.' : t('ما يخص برامجك ومحاضراتك يظهر هنا.', 'What concerns your programs and lectures shows here.')} />;
  return (
    <>
      {parts.map(([name, list], i) => (
        <View key={name}>
          <Lab t={name} first={!i} />
          {list.map((a) => {
            const [, ic, k] = LOOK.find(([re]) => re.test(a.type)) || [null, 'bell' as IconName, '' as SqKind];
            const body = t(a.bodyAr || '', a.bodyEn || a.bodyAr || '');
            return (
              <Tap key={a._id} scale={0.99} onPress={() => { read([a._id]); if (a.link) openLink(a.link, staff); }} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 12 }}>
                <Sqi n={ic} k={k} />
                <View style={{ flex: 1, minWidth: 0 }}><T f={a.readAt ? 's' : 'b'} size={15.5} lh={24}>{t(tidy(a.titleAr), a.titleEn || a.titleAr)}</T>{body ? <T size={13.5} lh={21.5} c="ink2" lines={3}>{body.split('\n')[0]}</T> : null}<T v="xs" c="ink3">{ago(a.createdAt, lang, staff)}</T></View>
                {a.readAt ? null : <View style={{ width: 11, height: 11, marginTop: 8, backgroundColor: c.gold }} />}
              </Tap>
            );
          })}
        </View>
      ))}
    </>
  );
}
export function ReadAll({ q, staff }: { q: Answer; staff: boolean }) {
  const { t } = useI18n();
  const read = useReadAlerts(q, staff);
  return q.data?.unread ? <Link t={staff ? 'علّم الكل مقروء' : t('قراءة الكل', 'Read all')} onPress={() => read()} /> : null;
}
