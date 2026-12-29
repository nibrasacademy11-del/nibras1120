// The menu of each role (16 Nov 2026): a short list that is always open, a handful of items each.
// Pages that belong together sit under one item and show as tabs at the top of the page
// (Customers: the customers, their sign-in accounts, data change requests, data access requests).
// The server still checks every request on its own; a tab the role cannot open is not listed.
//
// item fields: to (where the item opens), key (label), icon, end (exact match), tabs [{ to, key, sub }],
// sub: pages that are views of one tab (24 Dec 2026), chosen by the small switch under the tabs
// also (pages that belong to the item without a tab of their own)

const T = (to, key, sub) => (sub ? { to, key, sub } : { to, key });

const HOME = { to: '/', key: 'nv_home', icon: '⌂', end: true, tabs: [T('/', 'nv_dashboard'), T('/reports', 'reportsNav')] };
// (23 Dec 2026) what customers send from the website is here, not in the website settings; the
// advertisements are the owner's and the general manager's only
const CUSTOMERS = { to: '/customers', key: 'customers', icon: '◉', tabs: [T('/customers', 'customers'), T('/web-orders', 'wo_title'), T('/ads', 'ad_title'), T('/send-alert', 'bc_title'), T('/requests', 'nv_dataRequests'), T('/issued-documents', 'doc_title')], also: ['/customer-accounts', '/profile-requests', '/access-requests', '/lookup', '/leads', '/duplicates'] };
const FOLLOW_UP = { to: '/tasks', key: 'nv_followUp', icon: '✓', tabs: [T('/tasks', 'tasks'), T('/complaints', 'complaintsNav')] };
// everything of a program (its modules, lectures and groups) is added inside the program itself
const LEARNING = { to: '/programs', key: 'nv_learning', icon: '▤', tabs: [T('/programs', 'nv_programsAll'), T('/enrollments', 'enrollmentsNav'), T('/certificates', 'certificatesNav')], also: ['/groups', '/group-certificates'] };
const MONEY = { to: '/finance', key: 'nv_money', icon: '¤', also: ['/payments', '/approvals', '/accounts', '/expenses', '/currencies', '/periods'] };

const TEAM = { to: '/employees', key: 'nv_team', icon: '▦', tabs: [
  T('/employees', 'employees', [T('/employees', 'employees'), T('/teams', 'teams'), T('/my-team', 'mt_invitations')]),
  T('/attendance', 'nv_attendance', [T('/attendance', 'attendanceNav'), T('/leaves', 'leavesNav')]),
  T('/payroll', 'nv_payAll', [T('/payroll', 'payrollNav'), T('/commissions', 'commissionsNav')]),
  T('/performance', 'nv_evaluation', [T('/performance', 'reviewsNav'), T('/targets', 'tg_title')])
] };
const SETTINGS = { to: '/settings', key: 'nv_settings', icon: '⚙', tabs: [T('/settings', 'settings'), T('/website', 'websiteNav'), T('/user-accounts', 'userAccountsNav'), T('/audit', 'audit'), T('/system', 'systemNav')], also: ['/print-samples'] };

// a staff member's own things: their file, entitlements, review and account security
const mine = (extra = []) => ({ to: '/my-profile', key: 'nv_mine', icon: '☺', tabs: [T('/my-profile', 'mp_title'), ...extra, T('/security', 'security')] });

export const MENUS = {
  // The owner: everything
  super_admin: [
    HOME,
    CUSTOMERS,
    FOLLOW_UP,
    LEARNING,
    MONEY,
    TEAM,
    SETTINGS,
    // (9 Dec 2026) the owner's own page too: WhatsApp number, official mailbox, personal link
    mine()
  ],
  // The general manager: every page of the owner (12 Dec 2026); only the home page differs
  assistant: [
    HOME,
    CUSTOMERS,
    FOLLOW_UP,
    LEARNING,
    MONEY,
    TEAM,
    SETTINGS,
    mine([T('/my-payslips', 'myPayslipsNav')])
  ],
  // Customer service (8 Dec 2026): every customer file, certificates, payment statements and price quotes
  customer_service: [
    { to: '/', key: 'navMyDay', icon: '⌂', end: true },
    { ...CUSTOMERS, tabs: CUSTOMERS.tabs.filter((x) => !['/ads', '/send-alert'].includes(x.to)) },
    { to: '/certificates', key: 'certificatesNav', icon: '✪', tabs: [T('/certificates', 'certificatesNav'), T('/enrollments', 'enrollmentsNav')], also: ['/group-certificates'] },
    FOLLOW_UP,
    { to: '/attendance', key: 'navMyAttendance', icon: '◷', tabs: [T('/attendance', 'navMyAttendance'), T('/leaves', 'navMyLeaves')] },
    mine([T('/my-payslips', 'myPayslipsNav'), T('/my-performance', 'nv_myReview')])
  ],
  // A team leader: their own work and their team
  team_leader: [
    { to: '/', key: 'navMyDay', icon: '⌂', end: true },
    { to: '/customers', key: 'navMyCustomers', icon: '◉', tabs: [T('/customers', 'navMyCustomers'), T('/payment-links', 'op_links'), T('/lookup', 'nv_lookup'), T('/access-requests', 'nv_access')] },
    { to: '/my-team', key: 'mt_title', icon: '⚑', tabs: [T('/my-team', 'mt_title'), T('/performance', 'reviewsNav')] },
    { to: '/tasks', key: 'tasks', icon: '✓' },
    { to: '/attendance', key: 'navMyAttendance', icon: '◷', tabs: [T('/attendance', 'navMyAttendance'), T('/leaves', 'navMyLeaves')] },
    mine([T('/my-payslips', 'myPayslipsNav'), T('/my-performance', 'nv_myReview')])
  ],
  // The teams manager (24 Dec 2026): the leader's menu, over all their teams
  team_manager: [
    { to: '/', key: 'navMyDay', icon: '⌂', end: true },
    { to: '/customers', key: 'navMyCustomers', icon: '◉', tabs: [T('/customers', 'navMyCustomers'), T('/payment-links', 'op_links'), T('/lookup', 'nv_lookup'), T('/access-requests', 'nv_access')] },
    { to: '/my-team', key: 'mt_teams', icon: '⚑', tabs: [T('/my-team', 'mt_teams'), T('/performance', 'reviewsNav')] },
    { to: '/tasks', key: 'tasks', icon: '✓' },
    { to: '/attendance', key: 'navMyAttendance', icon: '◷', tabs: [T('/attendance', 'navMyAttendance'), T('/leaves', 'navMyLeaves')] },
    mine([T('/my-payslips', 'myPayslipsNav'), T('/my-performance', 'nv_myReview')])
  ],
  // An employee: their own customers and work
  employee: [
    { to: '/', key: 'navMyDay', icon: '⌂', end: true },
    { to: '/customers', key: 'navMyCustomers', icon: '◉', tabs: [T('/customers', 'navMyCustomers'), T('/lookup', 'nv_lookup'), T('/access-requests', 'nv_access')] },
    { to: '/tasks', key: 'tasks', icon: '✓' },
    { to: '/attendance', key: 'navMyAttendance', icon: '◷', tabs: [T('/attendance', 'navMyAttendance'), T('/leaves', 'navMyLeaves')] },
    mine([T('/my-payslips', 'myPayslipsNav'), T('/my-performance', 'nv_myReview')])
  ],
  customer: [
    { to: '/', key: 'myPrograms', icon: '▤', end: true },
    { to: '/my-lectures', key: 'myLectures', icon: '▶' },
    { to: '/my-payments', key: 'myPayments', icon: '¤' },
    { to: '/my-certificates', key: 'myCertificates', icon: '✪' },
    { to: '/my-complaints', key: 'myComplaints', icon: '✉' },
    { to: '/security', key: 'security', icon: '⚿' }
  ]
};

// Roles that no longer exist are read as their replacement (see lib/permissions.js)
const ROLE_OF = { student: 'customer', user: 'customer', admin: 'employee', hr_manager: 'employee', finance_manager: 'employee', accountant: 'employee', cms_manager: 'employee', customer_support: 'assistant' };
export const menuRole = (role) => (MENUS[role] ? role : ROLE_OF[role] || 'customer');

const matches = (to, path, end) => (end || to === '/' ? path === to : path === to || path.startsWith(`${to}/`));

export function menuItems({ role, zone = 'all' }) {
  const items = MENUS[menuRole(role)];
  if (zone === 'cms') return [{ to: '/website', key: 'websiteNav', icon: '◍' }, { to: '/security', key: 'security', icon: '⚿' }];
  return items;
}

// The menu item a page belongs to (its own link, or one of its tabs); the longest match wins
export function itemFor(items, path) {
  let found = null;
  let len = -1;
  for (const i of items) {
    // pages opened from inside an item (a group from its program) count as that item, without a tab
    for (const x of [{ to: i.to, end: i.end }, ...(i.tabs || []).flatMap((x) => [x, ...(x.sub || [])]), ...(i.also || []).map((to) => ({ to }))]) {
      if (matches(x.to, path, x.end) && x.to.length > len) { found = i; len = x.to.length; }
    }
  }
  return found;
}

// The tab a page belongs to, when it is one of the tab's own views
export const tabFor = (item, path) => (item?.tabs || []).find((x) => (x.sub ? x.sub : [x]).some((y) => matches(y.to, path, y.to === '/')));

// Kept for older callers and tests: the menu as one section
export function visibleSections({ role, zone = 'all' }) {
  return [{ key: 'menu', items: menuItems({ role, zone }) }];
}
