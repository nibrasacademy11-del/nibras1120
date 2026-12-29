// Sign-in accounts (16 Nov 2026): the accounts that are not in the team yet (people who signed up
// on the website), and (18 Nov 2026) the team's own accounts: owners, assistants, team leaders and
// employees, each with their role, raised or lowered from here by the owner or the assistant.
// Nobody adds employees by hand: a website account is converted.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, pickMessage } from '../api.js';
import { useAuth, useManagement } from '../auth.jsx';
import { useI18n } from '../i18n.jsx';
import { ErrorBox, Loading, Modal, Pager, Pill, useAction, useLoad, useTyped } from '../components/ui.jsx';
import PasswordDialog from '../components/AccountPassword.jsx';

const ROLES = ['super_admin', 'assistant', 'team_manager', 'team_leader', 'customer_service', 'employee', 'customer'];

// The teams a manager runs, ticked in a list. A team already with another manager says whose it is.
export function TeamPicks({ teams, value, onChange, userId }) {
  const { t, label } = useI18n();
  if (!teams.length) return <p className="muted">{t('tmg_noTeams')}</p>;
  return (
    <div className="team-picks">
      {teams.map((x) => (
        <label key={x._id} className="check">
          <input type="checkbox" checked={value.includes(x._id)} onChange={(e) => onChange(e.target.checked ? [...value, x._id] : value.filter((v) => v !== x._id))} />
          <span>
            <strong>{label({ ar: x.nameAr, en: x.nameEn })}</strong>
            <small className="muted"> · {t('mt_leader')}: {x.leader?.name || '—'}{x.manager && String(x.manager._id) !== String(userId) ? ` · ${t('tmg_with')} ${x.manager.name}` : ''}</small>
          </span>
        </label>
      ))}
    </div>
  );
}

// The teams of someone who already is a manager
export function ManagedTeams({ user, onClose, onSaved }) {
  const { t } = useI18n();
  const state = useLoad('/api/v2/teams');
  return (
    <Modal title={`${t('tmg_choose')}: ${user.name}`} onClose={onClose}>
      <Loading state={state}>{(d) => <ManagedTeamsForm user={user} teams={d.items} onClose={onClose} onSaved={onSaved} />}</Loading>
    </Modal>
  );
}
const managedBy = (teams, id) => teams.filter((x) => x.manager && String(x.manager._id) === String(id)).map((x) => x._id);
function ManagedTeamsForm({ user, teams, onClose, onSaved }) {
  const { t } = useI18n();
  const [picks, setPicks] = useState(managedBy(teams, user._id));
  const { busy, error, run } = useAction();
  const save = () => run(() => api(`/api/v2/team-managers/${user._id}`, { method: 'PUT', body: { teams: picks } })).then(onSaved).catch(() => {});
  return (
    <div className="stack">
      <p className="muted" style={{ margin: 0 }}>{t('tmg_hint')}</p>
      <TeamPicks teams={teams.filter((x) => x.active || picks.includes(x._id))} value={picks} onChange={setPicks} userId={user._id} />
      <ErrorBox error={error} />
      <div className="row">
        <button type="button" className="btn btn--primary" disabled={busy} onClick={save}>{t('save')}</button>
        <button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button>
      </div>
    </div>
  );
}

// Choosing someone's role; used here and on the Employees page
export function RoleDialog({ user, onClose, onSaved }) {
  const { t, en, lang } = useI18n();
  const { me } = useAuth();
  const [role, setRole] = useState(user.role);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isOwner = me.user.role === 'super_admin';
  const teams = useLoad('/api/v2/teams');
  const [picks, setPicks] = useState([]);
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await api(`/api/v2/users/${user._id}/role`, { method: 'POST', body: { role } });
      if (role === 'team_manager' && picks.length) await api(`/api/v2/team-managers/${user._id}`, { method: 'PUT', body: { teams: picks } });
      onSaved(role);
    } catch (e) {
      setError(pickMessage(e.message, lang));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={`${t('sa_change')}: ${user.name}`} onClose={onClose}>
      <div className="role-pick">
        {ROLES.filter((r) => r !== 'super_admin' || isOwner).map((r) => (
          <label key={r} className={`role-pick__opt${role === r ? ' on' : ''}`}>
            <input type="radio" name="role" value={r} checked={role === r} onChange={() => setRole(r)} />
            <strong>{en('role', r)}</strong>
            <small className="muted">{t(`sa_about_${r}`)}</small>
          </label>
        ))}
      </div>
      {role === 'team_manager' && user.role !== 'team_manager' && (
        <div className="stack">
          <strong>{t('tmg_choose')}</strong>
          <Loading state={teams}>{(d) => <TeamPicks teams={d.items.filter((x) => x.active)} value={picks} onChange={setPicks} userId={user._id} />}</Loading>
        </div>
      )}
      <p className="muted"><small>{t('sa_note')}</small></p>
      {error && <div className="alert alert--error">{error}</div>}
      <div className="row">
        <button type="button" className="btn btn--primary" disabled={busy || role === user.role} onClick={save}>{t('save')}</button>
        <button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button>
      </div>
    </Modal>
  );
}

export default function SignInAccounts() {
  const { t, fmtDay, en } = useI18n();
  const { me } = useAuth();
  const [kind, setKind] = useState('staff');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const state = useLoad(`/api/v2/accounts?page=${page}&kind=${kind}&q=${encodeURIComponent(search)}`, [kind]);
  useTyped(q, (v) => { setPage(1); setSearch(v); });
  const team = kind === 'staff';
  const [edit, setEdit] = useState(null);
  const [password, setPassword] = useState(null);
  const manages = useManagement();
  const [done, setDone] = useState(null);

  return (
    <>
      <div className="page-head">
        <h1 className="page-title">{t('userAccountsNav')}</h1>
        <Link className="btn btn--ghost" to="/employees">{t('sa_toTeam')}</Link>
      </div>
      <div className="tabs">{['staff', 'customers'].map((k) => <button key={k} type="button" className={`tab${kind === k ? ' active' : ''}`} onClick={() => { setKind(k); setPage(1); setDone(null); }}>{t(k === 'staff' ? 'sa_tabTeam' : 'sa_tabWebsite')}</button>)}</div>
      <p className="muted">{t(team ? 'sa_teamHint' : 'sa_hint')}</p>
      {done && <div className="alert alert--ok">{t('sa_done').replace('{name}', done.name)} {done.role !== 'customer' && <Link to="/employees">{t('sa_seeTeam')}</Link>}</div>}
      <section className="card">
        <form className="row" onSubmit={(e) => { e.preventDefault(); setPage(1); setSearch(q.trim()); }}>
          <input className="grow" placeholder={t('sa_search')} value={q} onChange={(e) => setQ(e.target.value)} />
          <button type="submit" className="btn btn--primary">{t('search')}</button>
        </form>
      </section>
      <section className="card">
        <Loading state={state}>
          {(d) => (
            <>
              <p className="muted"><small>{t('ca_total').replace('{n}', d.total)}</small></p>
              {!d.items.length ? <p className="muted">{t('ca_none')}</p> : (
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>{t('name')}</th><th>{t('wsEmail')}</th><th>{t('role')}</th><th>{t('registeredAt')}</th><th>{t('ca_lastLogin')}</th><th /></tr></thead>
                    <tbody>{d.items.map((u) => (
                      <tr key={u._id}>
                        <td><strong>{u.name}</strong>{u.phone && <><br /><small className="muted" dir="ltr">{u.phone}</small></>}</td>
                        <td dir="ltr">{u.email}</td>
                        <td><Pill tone={u.role === 'super_admin' ? 'gold' : team ? 'info' : 'muted'}>{en('role', u.role)}</Pill>{u.status === 'disabled' && <> <Pill tone="muted">{t('inactive')}</Pill></>}</td>
                        <td>{fmtDay(u.createdAt)}</td>
                        <td>{u.lastLoginAt ? fmtDay(u.lastLoginAt) : '—'}</td>
                        <td>
                          {String(u._id) === String(me.user.id) ? <small className="muted">{t('sa_you')}</small> : (u.role === 'super_admin' && me.user.role !== 'super_admin') ? null : (
                            <div className="row">
                              <button type="button" className={`btn btn--small ${team ? 'btn--ghost' : 'btn--primary'}`} onClick={() => { setDone(null); setEdit(u); }}>{t(team ? 'sa_change' : 'sa_makeStaff')}</button>
                              {manages && u.status !== 'disabled' && <button type="button" className="btn btn--small btn--ghost" onClick={() => setPassword(u)}>{t('pw_title')}</button>}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
              <Pager page={page} total={d.total} limit={d.limit} onPage={setPage} />
            </>
          )}
        </Loading>
      </section>
      {password && <PasswordDialog user={password} onClose={() => setPassword(null)} />}
      {edit && <RoleDialog user={edit} onClose={() => setEdit(null)} onSaved={(role) => { setDone({ name: edit.name, role }); setEdit(null); state.reload(); }} />}
    </>
  );
}
