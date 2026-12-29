import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth, useLeads } from './auth.jsx';
import { useI18n } from './i18n.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Security from './pages/Security.jsx';
import Audit from './pages/Audit.jsx';
import Customers from './pages/Customers.jsx';
import CustomerDetail from './pages/CustomerDetail.jsx';
import Lookup from './pages/Lookup.jsx';
import Tasks from './pages/Tasks.jsx';
import AccessRequests from './pages/AccessRequests.jsx';
import Employees, { Teams } from './pages/Employees.jsx';
import { Duplicates, Settings } from './pages/Admin.jsx';
import ChangePassword from './pages/ChangePassword.jsx';
import Programs, { ProgramDetail } from './pages/Programs.jsx';
import Enrollments, { EnrollmentDetail, MyPrograms, Reviews } from './pages/Enrollments.jsx';
import Commissions from './pages/Commissions.jsx';
import Reports, { ReportView } from './pages/Reports.jsx';
import Complaints, { MyComplaints } from './pages/Complaints.jsx';
import Attendance, { Attend, Kiosk, Leaves, PairDevice } from './pages/Attendance.jsx';
import SystemHealth from './pages/SystemHealth.jsx';
import Groups, { GroupDetail } from './pages/Groups.jsx';
import FinanceHub from './pages/FinanceHub.jsx';
import OnlinePayments from './pages/OnlinePayments.jsx';
import Website from './pages/Website.jsx';
import SignInAccounts from './pages/SignInAccounts.jsx';
import Requests from './pages/Requests.jsx';
import CustomerAccounts from './pages/CustomerAccounts.jsx';
import Payroll, { MyPayslips } from './pages/Payroll.jsx';
import PerformanceReviews, { MyReviews as MyPerformance } from './pages/Reviews.jsx';
import MyTeam from './pages/MyTeam.jsx';
import MyProfile from './pages/MyProfile.jsx';
import { IssuedDocPage, IssuedDocsList } from './pages/IssuedDocs.jsx';
import InviteResponse from './pages/InviteResponse.jsx';
import PrintSamples from './pages/PrintSamples.jsx';
import Leads from './pages/Crm360.jsx';
import WebOrders from './pages/WebOrders.jsx';
import Ads from './pages/Ads.jsx';
import SendAlert from './pages/SendAlert.jsx';
import Targets from './pages/Targets.jsx';
import MyLectures from './pages/MyLectures.jsx';
import ProfileRequests from './pages/ProfileRequests.jsx';
import Certificates, { CertificateDetail, MyCertificates } from './pages/Certificates.jsx';
import { BundlePage } from './pages/CertificateBundle.jsx';
import Payments, { AccountStatement, Accounts, Approvals, Currencies, Expenses, MyPayments, PaymentDetail, Periods } from './pages/Finance.jsx';

function Guard({ permission, minScope = 'own', children }) {
  const { can } = useAuth();
  const { t } = useI18n();
  if (permission && !can(permission, minScope)) return <div className="card empty">{t('forbidden')}</div>;
  return children;
}

// The money pages live in the finance page; their old addresses (alerts, saved links) open the right
// tab there, with the same filter. Whoever has no finance page keeps the page itself.
function InFinance({ tab, children }) {
  const { can } = useAuth();
  const { search } = useLocation();
  if (!can('accounts.view', 'all')) return children;
  const q = new URLSearchParams(search);
  q.set('tab', tab);
  return <Navigate to={`/finance?${q}`} replace />;
}

export default function App() {
  const { loading, me, zone, urls, can } = useAuth();
  const leads = useLeads();
  const { t } = useI18n();
  const location = useLocation();

  // The reception screen runs without a sign-in, on its station key
  if (location.pathname.startsWith('/kiosk/')) return <Routes><Route path="/kiosk/:id" element={<Kiosk />} /></Routes>;
  // A team invitation is answered without an account
  if (location.pathname.startsWith('/invite/')) return <Routes><Route path="/invite/:token" element={<InviteResponse />} /></Routes>;
  if (loading) return <div className="splash">{t('loading')}</div>;
  if (!me) return <Login />;

  // A temporary password is changed first
  if (me.security.mustChangePassword) {
    return <Layout><ChangePassword forced /></Layout>;
  }

  // cms.*: the website editor and the account's own security, nothing else
  if (zone === 'cms') {
    return (
      <Layout>
        <Routes>
          <Route path="/website" element={can('website.manage', 'all') ? <Website /> : <ElsewhereCard text={t('noCmsAccess')} href={`${urls.staff || ''}/portal/`} label={t('openStaff')} />} />
          <Route path="/security" element={<Security />} />
          <Route path="*" element={<Navigate to="/website" replace />} />
        </Routes>
      </Layout>
    );
  }

  // Customers have their page on the website (PLAN-V2 §3): the portal sends them there
  if (!me.user.isStaff) {
    const lang = document.documentElement.lang === 'en' ? 'en' : 'ar';
    window.location.replace(`${urls?.site || ''}/pages/${lang}/profile.html`);
    return <div className="splash">{t('loading')}</div>;
  }

  return (
    <Layout>
      <Routes>
        <Route path="/profile-requests" element={<Guard permission="profile_requests.view" minScope="all"><ProfileRequests /></Guard>} />
        <Route path="/" element={me.user.isStaff ? <Dashboard /> : <MyPrograms />} />
        <Route path="/my-programs" element={<MyPrograms />} />
        <Route path="/my-lectures" element={<MyLectures />} />
        <Route path="/my-payments" element={<MyPayments />} />
        <Route path="/my-certificates" element={<MyCertificates />} />
        <Route path="/my-complaints" element={<MyComplaints />} />
        <Route path="/system" element={['super_admin', 'assistant'].includes(me.user.role) ? <SystemHealth /> : <div className="card empty">{t('forbidden')}</div>} />
        <Route path="/attend" element={<Attend />} />
        <Route path="/attend/pair" element={<PairDevice />} />
        <Route path="/attendance" element={<Guard permission="attendance.view"><Attendance /></Guard>} />
        <Route path="/leaves" element={<Guard permission="leaves.view"><Leaves /></Guard>} />
        <Route path="/payroll" element={<Guard permission="payroll.view" minScope="all"><Payroll /></Guard>} />
        <Route path="/my-team" element={can('teams.invite', 'team') ? <MyTeam /> : <Navigate to="/" replace />} />
        <Route path="/my-profile" element={me.user.isStaff ? <MyProfile /> : <Navigate to="/" replace />} />
        <Route path="/performance" element={<Guard permission="reviews.create" minScope="team"><PerformanceReviews /></Guard>} />
        <Route path="/my-performance" element={<Guard permission="reviews.view"><MyPerformance /></Guard>} />
        <Route path="/my-payslips" element={<Guard permission="payroll.view"><MyPayslips /></Guard>} />
        <Route path="/my-payslips/:month" element={<Guard permission="payroll.view"><MyPayslips /></Guard>} />
        <Route path="/complaints" element={<Guard permission="complaints.view"><Complaints /></Guard>} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/reports/:id" element={<ReportView />} />
        <Route path="/insights" element={<Navigate to="/" replace />} />
        <Route path="/analytics" element={<Navigate to="/" replace />} />
        <Route path="/certificates" element={<Guard permission="certificates.view"><Certificates /></Guard>} />
        <Route path="/certificates/bundle/:no" element={<BundlePage />} />
        <Route path="/certificates/:id" element={<CertificateDetail />} />
        <Route path="/commissions" element={<Guard permission="commissions.view"><Commissions /></Guard>} />
        <Route path="/finance" element={<Guard permission="accounts.view" minScope="all"><FinanceHub /></Guard>} />
        <Route path="/payments" element={<InFinance tab="payments"><Guard permission="payments.view"><Payments /></Guard></InFinance>} />
        <Route path="/payment-links" element={<InFinance tab="online">{leads ? <OnlinePayments own /> : <Navigate to="/" replace />}</InFinance>} />
        <Route path="/payments/:id" element={<PaymentDetail />} />
        <Route path="/approvals" element={<InFinance tab="approvals"><Guard permission="payments.view"><Approvals /></Guard></InFinance>} />
        <Route path="/accounts" element={<InFinance tab="accounts"><Guard permission="accounts.view" minScope="all"><Accounts /></Guard></InFinance>} />
        <Route path="/accounts/:id" element={<Guard permission="accounts.view" minScope="all"><AccountStatement /></Guard>} />
        <Route path="/expenses" element={<InFinance tab="expenses"><Guard permission="expenses.view" minScope="all"><Expenses /></Guard></InFinance>} />
        <Route path="/currencies" element={<InFinance tab="currencies"><Guard permission="currencies.view" minScope="all"><Currencies /></Guard></InFinance>} />
        <Route path="/periods" element={<InFinance tab="periods"><Guard permission="accounts.view" minScope="all"><Periods /></Guard></InFinance>} />
        <Route path="/groups" element={<Guard permission="programs.view"><Groups /></Guard>} />
        <Route path="/groups/:id" element={<Guard permission="programs.view"><GroupDetail /></Guard>} />
        <Route path="/programs" element={<Guard permission="programs.view"><Programs /></Guard>} />
        <Route path="/programs/:id" element={<Guard permission="programs.view"><ProgramDetail /></Guard>} />
        <Route path="/enrollments" element={<Guard permission="enrollments.view"><Enrollments /></Guard>} />
        <Route path="/enrollments/:id" element={<Guard permission="enrollments.view"><EnrollmentDetail /></Guard>} />
        <Route path="/reviews" element={<Guard permission="enrollments.approve" minScope="team"><Reviews /></Guard>} />
        <Route path="/customers" element={<Guard permission="customers.view"><Customers /></Guard>} />
        <Route path="/web-orders" element={<Guard permission="customers.view" minScope="all"><WebOrders /></Guard>} />
        <Route path="/ads" element={['super_admin', 'assistant'].includes(me.user.role) ? <Ads /> : <div className="card empty">{t('forbidden')}</div>} />
        <Route path="/send-alert" element={['super_admin', 'assistant'].includes(me.user.role) ? <SendAlert /> : <div className="card empty">{t('forbidden')}</div>} />
        <Route path="/targets" element={['super_admin', 'assistant'].includes(me.user.role) ? <Targets /> : <div className="card empty">{t('forbidden')}</div>} />
        <Route path="/requests" element={<Guard permission="access_requests.view"><Requests /></Guard>} />
        <Route path="/customer-accounts" element={<Guard permission="customer_accounts.view" minScope="all"><CustomerAccounts /></Guard>} />
        <Route path="/print-samples" element={['super_admin', 'assistant'].includes(me.user.role) ? <PrintSamples /> : <div className="card empty">{t('forbidden')}</div>} />
        <Route path="/leads" element={<Guard permission="customers.view"><Leads /></Guard>} />
        <Route path="/website" element={zone === 'staff' && urls.cms
          ? <ElsewhereCard text={t('cmsMoved')} href={`${urls.cms || ''}/portal/website`} label={t('openCms')} />
          : can('website.manage', 'all') ? <Website /> : <div className="card empty">{t('forbidden')}</div>} />
        <Route path="/user-accounts" element={<Guard permission="users.view" minScope="all"><SignInAccounts /></Guard>} />
        <Route path="/customers/:id" element={<Guard permission="customer_lookup.view"><CustomerDetail /></Guard>} />
        <Route path="/issued-documents" element={<Guard permission="documents.view" minScope="all"><IssuedDocsList /></Guard>} />
        <Route path="/issued-documents/:id" element={<Guard permission="documents.view" minScope="all"><IssuedDocPage /></Guard>} />
        <Route path="/lookup" element={<Guard permission="customer_lookup.view"><Lookup /></Guard>} />
        <Route path="/tasks" element={<Guard permission="tasks.view"><Tasks /></Guard>} />
        <Route path="/access-requests" element={<Guard permission="access_requests.view"><AccessRequests /></Guard>} />
        <Route path="/employees" element={<Guard permission="employees.view"><Employees /></Guard>} />
        <Route path="/teams" element={<Guard permission="teams.view"><Teams /></Guard>} />
        <Route path="/duplicates" element={<Guard permission="customers.manage" minScope="all"><Duplicates /></Guard>} />
        <Route path="/settings" element={<Guard permission="settings.manage" minScope="all"><Settings /></Guard>} />
        <Route path="/security" element={<Security />} />
        <Route path="/audit" element={<Guard permission="audit.view" minScope="all"><Audit /></Guard>} />
        <Route path="*" element={<div className="card empty">{t('notFound')}</div>} />
      </Routes>
    </Layout>
  );
}

// A page that lives on another address (staff / cms): says so and links there
function ElsewhereCard({ text, href, label }) {
  return (
    <div className="card empty">
      <p>{text}</p>
      <a className="btn btn--primary" href={href}>{label}</a>
    </div>
  );
}
