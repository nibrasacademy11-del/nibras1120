// Where an alert, or a link from the website, leads inside the app. The server writes the portal's
// own paths (/customers/<id>, /finance?tab=receipts …); each is given its screen here.
import { router } from 'expo-router';
import { openPublic } from './web';

const ID = '([0-9a-f]{24})';
type To = string | ((m: RegExpMatchArray, q: URLSearchParams) => string);
const STAFF: [RegExp, To][] = [
  [new RegExp(`^/customers/${ID}`), (m, q) => `/team/customer/${m[1]}${q.get('tab') ? `?tab=${q.get('tab')}` : ''}`],
  [/^\/customers/, '/team/customers'],
  [/^\/web-orders/, '/team/orders'],
  [/^\/finance/, (_, q) => (q.get('tab') === 'receipts' ? '/team/receipts' : q.get('tab') === 'online' ? '/team/pay-links' : '/team/finance')],
  [new RegExp(`^/payments/${ID}`), (m) => `/team/payment/${m[1]}`],
  [/^\/payment-links/, '/team/pay-links'],
  [/^\/payments/, '/team/approvals'],
  [/^\/approvals/, '/team/approvals'],
  [/^\/expenses/, '/team/expenses'],
  [/^\/tasks/, '/team/tasks'],
  [/^\/access-requests/, '/team/access'],
  [/^\/complaints/, '/team/complaints'],
  [/^\/profile-requests/, '/team/data-requests'],
  [new RegExp(`^/enrollments/${ID}`), (m) => `/team/enrollment/${m[1]}`],
  [/^\/reviews/, '/team/modules'],
  [/^\/certificates/, '/team/certificates'],
  [new RegExp(`^/groups/${ID}`), (m) => `/team/chat/${m[1]}`],
  [/^\/attendance/, '/team/attendance'],
  [/^\/leaves/, '/team/leaves'],
  [/^\/commissions/, '/team/pay'],
  [/^\/my-payslips/, '/team/pay'],
  [/^\/my-performance/, '/team/performance'],
  [/^\/my-team/, '/team/people'],
  [new RegExp(`^/employees/${ID}`), (m) => `/team/employee/${m[1]}`],
  [/^\/employees/, '/team/people'],
  [/^\/system/, '/team/system'],
];
const CUSTOMER: [RegExp, To][] = [
  [/^\/my-payments/, '/orders'],
  [/^\/(my-)?certificates/, '/learn?tab=certs'],
  [/^\/my-lectures/, '/learn?tab=week'],
  [new RegExp(`^/groups/${ID}`), (m) => `/chat/${m[1]}`],
  [/^\/(my-)?profile/, '/profile'],
  [/^\/complaints/, '/complaint'],
  [/^\/pages\/(ar|en)\/profile/, '/profile'],
];

export function screenOf(link: string, staff: boolean): string | null {
  const [path, query = ''] = link.split('?');
  for (const [re, to] of staff ? STAFF : CUSTOMER) {
    const m = path.match(re);
    if (m) return typeof to === 'string' ? to : to(m, new URLSearchParams(query));
  }
  return null;
}
export function openLink(link: string, staff: boolean) {
  if (/^https?:/.test(link)) { openPublic(link); return; }
  router.push((screenOf(link, staff) || (staff ? '/team/alerts' : '/notes')) as any);
}
