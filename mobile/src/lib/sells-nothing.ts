import { CHANNEL } from './channel';

// The app sells nothing (the owner's decision, 28 Dec 2026): no prices, no cart, no amounts due, and no
// links to the website's shop, on iPhone and Android alike. The stores do not allow an app to sell
// lessons, or to point to paying for them, outside their own purchases. Paying is on the website only.
// Reminders of what is owed and price quotes are not shown here either (nor sent to the phone by
// lib/push.js); the customer has them on the website and by email. Only customers get these types; the team's own finance alerts are not touched.
export const SILENT: string[] = ['payment_reminder', 'quote_issued'];
// This copy was downloaded from the academy's website, not from a store: discounts the academy sends
// reach it. The copies in the stores never show them (lib/push.js does not send them there either).
export const FROM_SITE = CHANNEL === 'site-download';
// Quotes sent on 28 and 29 Dec 2026 were saved as 'document_issued', so they are told by their title
const hidden = (a: { type: string; titleAr?: string }) => (a.type === 'offer' && !FROM_SITE) || SILENT.includes(a.type) || (a.type === 'document_issued' && !!a.titleAr?.startsWith('وصلك عرض سعر'));
export function allowedAlerts<A extends { items: { type: string; titleAr?: string; readAt?: string | null }[]; unread: number }>(r: A): A {
  const out = r.items.filter(hidden);
  return out.length ? { ...r, items: r.items.filter((a) => !hidden(a)), unread: Math.max(0, r.unread - out.filter((a) => !a.readAt).length) } : r;
}
