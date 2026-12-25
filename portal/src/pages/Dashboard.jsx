import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { useI18n } from '../i18n.jsx';
import { api } from '../api.js';
import { ErrorBox, Loading, Pill, useAction, useLoad } from '../components/ui.jsx';
import OwnerHome from './OwnerHome.jsx';
import ManagerHome from './ManagerHome.jsx';
import MyDay from './MyDay.jsx';
import ReferralCard from '../components/ReferralCard.jsx';

const ORDER = ['lead', 'interested', 'customer', 'lost', 'inactive'];

function StatusBars({ counts, base }) {
  const { en } = useI18n();
  const total = ORDER.reduce((a, s) => a + (counts[s] || 0), 0) || 1;
  return (
    <ul className="bars">
      {ORDER.map((s) => (
        <li key={s}>
          <Link to={`${base}status=${s}`}>{en('status', s)}</Link>
          <span className="bar"><span className={`bar-fill bar--${s}`} style={{ width: `${((counts[s] || 0) / total) * 100}%` }} /></span>
          <strong>{counts[s] || 0}</strong>
        </li>
      ))}
    </ul>
  );
}

// ---- blocks shown by permission: the same page serves the owner, admins, managers and employees ----

function AttendanceToday() {
  const { t } = useI18n();
  const state = useLoad('/api/v2/attendance/today');
  return (
    <Loading state={state}>
      {(d) => (
        <section className="card">
          <div className="card-head"><h2>{t('dbAttendance')}</h2><Link className="btn btn--small" to="/attendance">{t('attendanceNav')}</Link></div>
          <div className="grid grid--4">
            <div className="stat"><small>{t('dbIn')}</small><strong>{d.counts.in}</strong></div>
            <div className="stat"><small>{t('dbNotIn')}</small><strong className={d.counts.not_in ? 'warn' : ''}>{d.counts.not_in}</strong></div>
            <div className="stat"><small>{t('dbLate')}</small><strong className={d.counts.late ? 'warn' : ''}>{d.counts.late}</strong></div>
            <div className="stat"><small>{t('dbOnLeave')}</small><strong>{d.counts.leave}</strong></div>
          </div>
        </section>
      )}
    </Loading>
  );
}

function MyAttendance() {
  const { t } = useI18n();
  const state = useLoad('/api/v2/attendance/me');
  return (
    <Loading state={state}>
      {(d) => (
        <section className="card">
          <div className="card-head"><h2>{t('dbMyMonth')}</h2><Link className="btn btn--small" to="/attendance">{t('attendanceNav')}</Link></div>
          <div className="grid grid--4">
            <div className="stat"><small>{t('dbPresentDays')}</small><strong>{d.summary.present} {t('tg_of')} {d.summary.workingDays}</strong></div>
            <div className="stat"><small>{t('dbAbsentDays')}</small><strong className={d.summary.absent ? 'warn' : ''}>{d.summary.absent}</strong></div>
            <div className="stat"><small>{t('dbLateMinutes')}</small><strong className={d.summary.lateMinutes ? 'warn' : ''}>{d.summary.lateMinutes}</strong></div>
            <div className="stat"><small>{t('dbLeaveDays')}</small><strong>{d.summary.leave}</strong></div>
          </div>
        </section>
      )}
    </Loading>
  );
}

const TITLES = { owner: 'dbOwnerTitle', admin: 'dbAdminTitle', manager: 'dbManagerTitle', employee: 'dbEmployeeTitle' };

// A team leader asked me to join their team: accept or reject it here
function JoinInvites() {
  const { t, fmtDate } = useI18n();
  const state = useLoad('/api/v2/me/team-join-requests');
  const { busy, error, run } = useAction();
  const items = state.data ? state.data.items : [];
  if (!items.length) return null;
  const answer = (j, what) => run(async () => { await api(`/api/v2/me/team-join-requests/${j._id}/${what}`, { method: 'POST', body: {} }); state.reload(); if (what === 'accept') window.location.reload(); });
  return (
    <section className="card join-invites">
      <h2>{t('jr_myTitle')}</h2>
      <ErrorBox error={error} />
      {items.map((j) => (
        <div key={j._id} className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <span><strong>{j.invitedBy}</strong> {t('jr_asks')} <strong>{j.team}</strong>{j.leader && j.leader !== j.invitedBy ? <small className="muted"> · {t('mt_leader')}: {j.leader}</small> : null}<br /><small className="muted">{t('mt_expires')}: {fmtDate(j.expiresAt)}</small></span>
          <span className="row">
            <button type="button" className="btn btn--primary" disabled={busy} onClick={() => answer(j, 'accept').catch(() => {})}>{t('jr_accept')}</button>
            <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => window.confirm(t('jr_rejectConfirm')) && answer(j, 'reject').catch(() => {})}>{t('jr_reject')}</button>
          </span>
        </div>
      ))}
    </section>
  );
}

export default function Dashboard() {
  const { me, can } = useAuth();
  const { t, label, lang } = useI18n();
  const state = useLoad('/api/v2/dashboard');
  const { user } = me;
  const level = user.level || 'employee';
  // The owner's home is the full analytics of the academy
  // the general manager's is the work itself, without the totals and the charts
  if (level === 'owner') return user.role === 'super_admin' ? <OwnerHome /> : <ManagerHome />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t(TITLES[level] || 'dbEmployeeTitle')}</h1>
          <p className="muted" style={{ margin: 0 }}>{t('welcome')}{lang === 'ar' ? '، ' : ', '}{user.name} · {label(user.roleLabel)}{user.isPrimaryOwner ? <> · <Pill tone="gold">{t('dbPrimaryOwner')}</Pill></> : null}</p>
        </div>
      </div>
      {user.isStaff && <JoinInvites />}
      <MyDay />
      <Loading state={state}>
        {(d) => (
          <>
            {d.mine && (
              <>
                {(d.mine.accessPending > 0 || d.mine.noContact7Days > 0) && (
                  <div className="attention">
                    {d.mine.accessPending > 0 && <Link to="/access-requests" className="is-hot"><b>{d.mine.accessPending}</b>{t('accessPending')}</Link>}
                    {d.mine.noContact7Days > 0 && <Link to="/customers?mine=1&noFollowUpDays=7" className="is-warm"><b>{d.mine.noContact7Days}</b>{t('noContact7')}</Link>}
                  </div>
                )}
                <section className="card">
                  <h2>{t('myCustomers')}</h2>
                  <StatusBars counts={d.mine.customers} base="/customers?mine=1&" />
                </section>
              </>
            )}
            {d.team && (
              <section className="card">
                <h2>{t('teamCustomers')} <small className="muted">· {d.team.members} {t('members')}</small></h2>
                <StatusBars counts={d.team.customers} base="/customers?" />
                <h3>{t('byOwner')}</h3>
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>{t('owner')}</th><th>{t('total')}</th><th>{t('customer')}</th><th>{t('newThisMonth')}</th></tr></thead>
                    <tbody>{d.team.byOwner.map((r) => <tr key={r._id || 'none'}><td>{r.name || t('unassigned')}</td><td>{r.total}</td><td>{r.customers}</td><td>{r.newThisMonth}</td></tr>)}</tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </Loading>
      {can('attendance.view', 'team') && <AttendanceToday />}
      {level !== 'manager' && can('attendance.view') && <MyAttendance />}
      {user.isStaff && <ReferralCard compact />}
    </>
  );
}
