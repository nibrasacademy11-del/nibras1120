import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ManagedTeams, RoleDialog } from './SignInAccounts.jsx';
import PasswordDialog from '../components/AccountPassword.jsx';
import { AddExisting } from './MyTeam.jsx';
import { api } from '../api.js';
import { useAuth, useManagement } from '../auth.jsx';
import { useI18n } from '../i18n.jsx';
import { ErrorBox, Field, Loading, Modal, Pill, StaffSelect, useAction, useLoad } from '../components/ui.jsx';
import { Money } from '../pages/Finance.jsx';

// The academy's staff roles (PLAN-V2): the owner is set from the server, not here
const STAFF_ROLES = ['employee', 'team_leader', 'team_manager', 'customer_service', 'assistant'];

function useOrg() {
  const teams = useLoad('/api/v2/teams');
  const departments = useLoad('/api/v2/departments');
  return { teams: teams.data?.items || [], departments: departments.data?.items || [], reload: () => { teams.reload(); departments.reload(); } };
}

function EmployeeForm({ emp, onClose, onSaved }) {
  const { t, en, label } = useI18n();
  const { me, can } = useAuth();
  const org = useOrg();
  const [f, setF] = useState({
    nameAr: emp?.nameAr || '', nameEn: emp?.nameEn || '', email: emp?.user?.email || '', phone: emp?.phone || '', jobTitle: emp?.jobTitle || '',
    department: emp?.department?._id || '', team: emp?.team?._id || '', role: emp?.user?.role || 'employee', hireDate: emp?.hireDate ? emp.hireDate.slice(0, 10) : '', reason: ''
  });
  const [temp, setTemp] = useState(null);
  const { busy, error, run } = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const roles = STAFF_ROLES;
  const canRole = !emp || can('users.manage', 'all');

  const submit = (e) => {
    e.preventDefault();
    const body = { ...f, department: f.department || null, team: f.team || null };
    if (emp && (!canRole || f.role === emp.user?.role)) delete body.role;
    const req = emp ? api(`/api/v2/employees/${emp._id}`, { method: 'PUT', body: { ...body, __v: emp.__v } }) : api('/api/v2/employees', { method: 'POST', body });
    // a new person gets an email with a link to choose their password; without email the link shows here once
    run(() => req).then((d) => (d.emailed || d.setupLink ? setTemp(d) : onSaved())).catch(() => {});
  };

  if (temp) {
    return (
      <Modal title={t('staffSetupTitle')} onClose={onSaved}>
        <div className="stack">
          {temp.emailed ? <div className="alert alert--ok">{t('staffSetupEmailed')}</div> : (
            <>
              <p className="muted">{t('staffSetupHint')}</p>
              <code className="big-code" dir="ltr" style={{ wordBreak: 'break-all', fontSize: '.85rem' }}>{temp.setupLink}</code>
              <div><button type="button" className="btn" onClick={() => navigator.clipboard?.writeText(temp.setupLink)}>{t('staffSetupCopy')}</button></div>
            </>
          )}
          <div><button type="button" className="btn btn--primary" onClick={onSaved}>{t('done')}</button></div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={emp ? t('edit') : t('newEmployee')} onClose={onClose} wide>
      <form className="form-grid" onSubmit={submit}>
        <Field label={`${t('nameAr')} *`}><input required value={f.nameAr} onChange={set('nameAr')} /></Field>
        <Field label={t('nameEn')}><input dir="ltr" value={f.nameEn} onChange={set('nameEn')} /></Field>
        {!emp && <Field label={`${t('email')} *`}><input dir="ltr" type="email" required value={f.email} onChange={set('email')} /></Field>}
        <Field label={t('phone')}><input dir="ltr" value={f.phone} onChange={set('phone')} /></Field>
        <Field label={t('jobTitle')}><input value={f.jobTitle} onChange={set('jobTitle')} /></Field>
        <Field label={t('department')}>
          <select value={f.department} onChange={set('department')}><option value="">{t('none')}</option>{org.departments.map((d) => <option key={d._id} value={d._id}>{label({ ar: d.nameAr, en: d.nameEn })}</option>)}</select>
        </Field>
        <Field label={t('team')}>
          <select value={f.team} onChange={set('team')}><option value="">{t('none')}</option>{org.teams.map((x) => <option key={x._id} value={x._id}>{label({ ar: x.nameAr, en: x.nameEn })}</option>)}</select>
        </Field>
        {canRole && <Field label={t('role')}><select value={f.role} onChange={set('role')}>{roles.map((r) => <option key={r} value={r}>{en('role', r)}</option>)}</select></Field>}
        <Field label={t('hireDate')}><input type="date" value={f.hireDate} onChange={set('hireDate')} /></Field>
        {emp && <Field label={`${t('reason')} (${t('optional')})`}><input value={f.reason} onChange={set('reason')} /></Field>}
        <div className="field--wide"><ErrorBox error={error} /></div>
        <div className="row field--wide"><button className="btn btn--primary" disabled={busy}>{t('save')}</button><button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button></div>
      </form>
    </Modal>
  );
}

function Offboard({ emp, onClose, onDone }) {
  const { t } = useI18n();
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const work = useLoad(`/api/v2/employees/${emp._id}`);
  const open = work.data?.open;
  const { busy, error, run } = useAction();
  return (
    <Modal title={`${t('offboard')}: ${emp.nameAr}`} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); run(() => api(`/api/v2/employees/${emp._id}/offboard`, { method: 'POST', body: { transferTo: to || undefined, reason } })).then(onDone).catch(() => {}); }}>
        <p className="muted">{t('offboardHint')}</p>
        {open?.any && <div className="alert alert--warn">{t('offboardOpen').replace('{c}', open.customers).replace('{t}', open.tasks)}</div>}
        {open && !open.any && <p className="muted">{t('offboardNothing')}</p>}
        <Field label={open?.any ? t('transferToRequired') : t('transferTo')}><StaffSelect value={to} onChange={setTo} exclude={[emp.user?._id]} allowEmpty /></Field>
        <Field label={t('reason')}><input required value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <ErrorBox error={error} />
        <div className="row"><button className="btn btn--danger" disabled={busy || !open || (open.any && !to)}>{t('offboard')}</button><button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button></div>
      </form>
    </Modal>
  );
}

// What moved, in words: shown after a transfer or a deletion
const movedLine = (t, m) => t('em_moved').replace('{c}', m.customers).replace('{e}', m.enrollments).replace('{t}', m.tasks).replace('{p}', m.complaints);

// Everything one employee holds goes to another; both keep working
function TransferData({ emp, onClose }) {
  const { t } = useI18n();
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [moved, setMoved] = useState(null);
  const work = useLoad(`/api/v2/employees/${emp._id}`);
  const open = work.data?.open;
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    run(() => api(`/api/v2/employees/${emp._id}/transfer`, { method: 'POST', body: { transferTo: to, reason } })).then((d) => setMoved(d.moved)).catch(() => {});
  };
  return (
    <Modal title={`${t('em_transfer')}: ${emp.nameAr}`} onClose={onClose}>
      {moved ? (
        <div className="stack">
          <div className="alert alert--ok">{movedLine(t, moved)}</div>
          <div><button type="button" className="btn btn--primary" onClick={onClose}>{t('done')}</button></div>
        </div>
      ) : (
        <form className="stack" onSubmit={submit}>
          <p className="muted">{t('em_transferHint')}</p>
          {open && <p>{t('em_has').replace('{c}', open.customers).replace('{t}', open.tasks)}</p>}
          <Field label={t('em_receiver')}><StaffSelect value={to} onChange={setTo} exclude={[emp.user?._id]} allowEmpty /></Field>
          <Field label={`${t('statusReason')} (${t('optional')})`}><input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <ErrorBox error={error} />
          <div className="row"><button className="btn btn--primary" disabled={busy || !to}>{t('em_transfer')}</button><button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button></div>
        </form>
      )}
    </Modal>
  );
}

// For good, and only for the owner and the general manager. The employee's number is typed to confirm.
function DeleteEmployee({ emp, onClose, onDone }) {
  const { t } = useI18n();
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState('');
  const [moved, setMoved] = useState(null);
  const work = useLoad(`/api/v2/employees/${emp._id}`);
  const open = work.data?.open;
  const owed = work.data?.owed;
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    run(() => api(`/api/v2/employees/${emp._id}/delete`, { method: 'POST', body: { transferTo: to || undefined, reason, confirm } })).then((d) => setMoved(d.moved)).catch(() => {});
  };
  if (moved) {
    return (
      <Modal title={t('em_delete')} onClose={onDone}>
        <div className="stack">
          <div className="alert alert--ok">{t('em_deleted').replace('{n}', emp.nameAr)}{to && <> {movedLine(t, moved)}</>}</div>
          <div><button type="button" className="btn btn--primary" onClick={onDone}>{t('done')}</button></div>
        </div>
      </Modal>
    );
  }
  const typed = confirm.trim().toUpperCase() === emp.employeeNo.toUpperCase();
  return (
    <Modal title={`${t('em_delete')}: ${emp.nameAr}`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="alert alert--warn">{t('em_deleteHint')}</div>
        <p className="muted">{t('em_deleteKept')}</p>
        {[['em_owedCommissions', owed?.commissions], ['em_owedAdvances', owed?.advances]].map(([k, list]) => list?.length > 0 && (
          <div className="alert alert--warn" key={k}>{t(k)}: {list.map((x) => <Money key={x.currency} amount={x.amount} currency={x.currency} strong />)}</div>
        ))}
        {open && <p>{open.any ? t('em_has').replace('{c}', open.customers).replace('{t}', open.tasks) : t('offboardNothing')}</p>}
        <Field label={open?.any ? t('transferToRequired') : `${t('em_receiver')} (${t('optional')})`}><StaffSelect value={to} onChange={setTo} exclude={[emp.user?._id]} allowEmpty /></Field>
        <Field label={`${t('statusReason')} (${t('optional')})`}><input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <Field label={<>{t('em_typeNo')} <strong dir="ltr">{emp.employeeNo}</strong></>}><input dir="ltr" autoComplete="off" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
        <ErrorBox error={error} />
        <div className="row"><button className="btn btn--danger" disabled={busy || !open || !typed || (open.any && !to)}>{t('em_delete')}</button><button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button></div>
      </form>
    </Modal>
  );
}

function History({ emp, onClose }) {
  const { t, label, fmtDay } = useI18n();
  const state = useLoad(`/api/v2/employees/${emp._id}`);
  return (
    <Modal title={`${t('history')}: ${emp.nameAr}`} onClose={onClose} wide>
      <Loading state={state}>
        {({ item }) => (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>{t('from')}</th><th>{t('to')}</th><th>{t('department')}</th><th>{t('team')}</th><th>{t('jobTitle')}</th><th>{t('reason')}</th><th>{t('who')}</th></tr></thead>
              <tbody>
                {item.history.slice().reverse().map((h, i) => (
                  <tr key={i}>
                    <td>{fmtDay(h.from)}</td><td>{h.to ? fmtDay(h.to) : '—'}</td>
                    <td>{h.department ? label({ ar: h.department.nameAr, en: h.department.nameEn }) : '—'}</td>
                    <td>{h.team ? label({ ar: h.team.nameAr, en: h.team.nameEn }) : '—'}</td>
                    <td>{h.jobTitle}</td><td>{h.reason}</td><td>{h.by?.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Loading>
    </Modal>
  );
}

export default function Employees() {
  // the signed-in person (never edits their own extra permissions)
  const { t, en, label, fmtDate } = useI18n();
  const { can, me } = useAuth();
  const manages = useManagement();
  const [status, setStatus] = useState('active');
  const [dialog, setDialog] = useState(null);
  const state = useLoad(`/api/v2/employees?status=${status}`);
  const close = () => setDialog(null);
  const done = () => { setDialog(null); state.reload(); };
  return (
    <>
      <div className="page-head">
        <h1 className="page-title">{t('employees')}</h1>
        {can('users.manage', 'all') && <Link className="btn btn--ghost" to="/user-accounts">+ {t('emp_fromAccounts')}</Link>}
      </div>
      <p className="muted">{t('emp_fromAccountsHint')}</p>
      <div className="tabs">
        {['active', 'left'].map((s) => <button key={s} type="button" className={`tab${status === s ? ' active' : ''}`} onClick={() => setStatus(s)}>{t(s)}</button>)}
      </div>
      <section className="card">
        <Loading state={state}>
          {(d) => (!d.items.length ? <p className="muted">{t('noData')}</p> : (
            <div className="table-wrap table-wrap--cards table-wrap--wide">
              <table className="table">
                <thead><tr><th>{t('name')}</th><th>{t('role')}</th><th>{t('department')}</th><th>{t('signedInAt')}</th><th /></tr></thead>
                <tbody>
                  {d.items.map((e) => (
                    <tr key={e._id}>
                      <td data-label={t('name')} className="cell-first"><strong>{label({ ar: e.nameAr, en: e.nameEn })}</strong><br /><small className="muted" dir="ltr">{e.employeeNo} · {e.user?.email}</small></td>
                      <td data-label={t('role')} className="cell-second">{en('role', e.user?.role)}{e.jobTitle && <div className="muted">{e.jobTitle}</div>}</td>
                      <td data-label={t('department')}>{e.department ? label({ ar: e.department.nameAr, en: e.department.nameEn }) : '—'}{e.team && <div className="muted">{label({ ar: e.team.nameAr, en: e.team.nameEn })}</div>}</td>
                      <td data-label={t('signedInAt')}>{e.user?.lastLoginAt ? fmtDate(e.user.lastLoginAt) : '—'}</td>
                      <td className="cell-actions">
                        <div className="emp-actions">
                        <button type="button" className="btn btn--small" onClick={() => setDialog({ kind: 'history', emp: e })}>{t('history')}</button>
                        {e.status === 'active' && can('employees.update') && <button type="button" className="btn btn--small" onClick={() => setDialog({ kind: 'edit', emp: e })}>{t('edit')}</button>}
                        {e.status === 'active' && can('users.manage', 'all') && e.user && <button type="button" className="btn btn--small btn--ghost" onClick={() => setDialog({ kind: 'role', emp: e })}>{t('sa_change')}</button>}
                        {e.status === 'active' && can('employees.manage', 'all') && <button type="button" className="btn btn--small" onClick={() => setDialog({ kind: 'offboard', emp: e })}>{t('offboard')}</button>}
                        {e.status === 'active' && can('employees.manage', 'all') && <button type="button" className="btn btn--small" onClick={() => setDialog({ kind: 'transfer', emp: e })}>{t('em_transfer')}</button>}
                        {manages && e.status === 'active' && e.user && e.user._id !== me?.user?.id && (e.user.role !== 'super_admin' || me.user.role === 'super_admin') && <button type="button" className="btn btn--small btn--ghost" onClick={() => setDialog({ kind: 'password', emp: e })}>{t('pw_title')}</button>}
                        {manages && e.user && e.user._id !== me?.user?.id && <button type="button" className="btn btn--small btn--danger" onClick={() => setDialog({ kind: 'delete', emp: e })}>{t('em_delete')}</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </Loading>
      </section>
      {dialog?.kind === 'role' && <RoleDialog user={{ _id: dialog.emp.user._id, name: dialog.emp.nameAr, role: dialog.emp.user.role }} onClose={close} onSaved={done} />}
      {dialog?.kind === 'password' && <PasswordDialog user={{ id: dialog.emp.user._id, name: dialog.emp.nameAr }} onClose={close} />}
      {dialog?.kind === 'edit' && <EmployeeForm emp={dialog.emp} onClose={close} onSaved={done} />}
      {dialog?.kind === 'offboard' && <Offboard emp={dialog.emp} onClose={close} onDone={done} />}
      {dialog?.kind === 'transfer' && <TransferData emp={dialog.emp} onClose={close} />}
      {dialog?.kind === 'delete' && <DeleteEmployee emp={dialog.emp} onClose={close} onDone={done} />}
      {dialog?.kind === 'history' && <History emp={dialog.emp} onClose={close} />}
    </>
  );
}

export function Teams() {
  const { t, label } = useI18n();
  const { can } = useAuth();
  const teams = useLoad('/api/v2/teams');
  const departments = useLoad('/api/v2/departments');
  const staff = useLoad('/api/v2/staff');
  const managers = (staff.data?.items || []).filter((x) => x.role === 'team_manager');
  const [dialog, setDialog] = useState(null);
  const canEdit = can('teams.update', 'all');
  const canMove = can('teams.assign', 'all');
  const done = () => { setDialog(null); teams.reload(); departments.reload(); };

  return (
    <>
      <div className="page-head">
        <h1 className="page-title">{t('teams')}</h1>
        {canEdit && (
          <div className="row">
            <button type="button" className="btn btn--ghost" onClick={() => setDialog({ kind: 'department' })}>+ {t('newDepartment')}</button>
            <button type="button" className="btn btn--primary" onClick={() => setDialog({ kind: 'team' })}>+ {t('newTeam')}</button>
          </div>
        )}
      </div>
      <section className="card">
        <h2>{t('teams')}</h2>
        <Loading state={teams}>
          {(d) => (!d.items.length ? <p className="muted">{t('noData')}</p> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>{t('name')}</th><th>{t('department')}</th><th>{t('leader')}</th><th>{t('tmg_manager')}</th><th>{t('members')}</th><th /></tr></thead>
                <tbody>
                  {d.items.map((x) => (
                    <tr key={x._id} className={x.active ? '' : 'muted'}>
                      <td><strong>{label({ ar: x.nameAr, en: x.nameEn })}</strong></td>
                      <td>{x.department ? label({ ar: x.department.nameAr, en: x.department.nameEn }) : '—'}</td>
                      <td>{x.leader ? x.leader.name : '—'}{canEdit && x.leaderOutside && <div className="muted"><small>{t('tmg_leaderOutside')}</small></div>}</td>
                      <td>{x.manager ? x.manager.name : '—'}</td>
                      <td>{x.members}</td>
                      <td className="actions">
                        {canMove && <button type="button" className="btn btn--small btn--primary" onClick={() => setDialog({ kind: 'members', item: x })}>{t('tm_members')}</button>}
                        {canEdit && <button type="button" className="btn btn--small" onClick={() => setDialog({ kind: 'team', item: x })}>{t('edit')}</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </Loading>
      </section>
      {canEdit && (
        <section className="card">
          <h2>{t('tmg_managers')}</h2>
          <p className="muted">{t('tmg_hint')}</p>
          {!managers.length ? <p className="empty">{t('tmg_none')} <Link to="/user-accounts">{t('tmg_goAccounts')}</Link></p> : (
            <ul className="pick-list">
              {managers.map((m) => {
                const his = (teams.data?.items || []).filter((x) => x.manager && String(x.manager._id) === m.id);
                return (
                  <li key={m.id}>
                    <span><strong>{m.name}</strong><br /><small className="muted">{his.length ? his.map((x) => label({ ar: x.nameAr, en: x.nameEn })).join(' · ') : t('mt_noTeams')}</small></span>
                    <button type="button" className="btn btn--small btn--primary" onClick={() => setDialog({ kind: 'managed', user: { _id: m.id, name: m.name } })}>{t('tmg_choose')}</button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
      <section className="card">
        <h2>{t('departments')}</h2>
        <Loading state={departments}>
          {(d) => (!d.items.length ? <p className="muted">{t('noData')}</p> : (
            <ul className="plain-list">
              {d.items.map((x) => (
                <li key={x._id}>{label({ ar: x.nameAr, en: x.nameEn })} {!x.active && <Pill tone="muted">—</Pill>} {canEdit && <button type="button" className="link" onClick={() => setDialog({ kind: 'department', item: x })}>{t('edit')}</button>}</li>
              ))}
            </ul>
          ))}
        </Loading>
      </section>
      {dialog && dialog.kind === 'members' && <TeamMembers team={dialog.item} teams={teams.data?.items || []} onClose={() => setDialog(null)} onChanged={teams.reload} />}
      {dialog && dialog.kind === 'managed' && <ManagedTeams user={dialog.user} onClose={() => setDialog(null)} onSaved={done} />}
      {dialog && !['members', 'managed'].includes(dialog.kind) && <OrgForm kind={dialog.kind} item={dialog.item} departments={departments.data?.items || []} onClose={() => setDialog(null)} onSaved={done} />}
    </>
  );
}

// Who is in a team: add someone, move them to another team or take them out, all at once
function TeamMembers({ team, teams, onClose, onChanged }) {
  const { t, label, en } = useI18n();
  const list = useLoad(`/api/v2/employees?status=active&team=${team._id}&limit=500`);
  const [adding, setAdding] = useState(false);
  const { busy, error, run } = useAction();
  const changed = () => { list.reload(); onChanged(); };
  const move = (emp, to) => run(() => api(`/api/v2/employees/${emp._id}`, { method: 'PUT', body: { team: to || null, __v: emp.__v } })).then(changed).catch(() => {});
  const others = teams.filter((x) => x.active && x._id !== team._id);
  if (adding) return <AddExisting fixedTeam={team} onClose={() => setAdding(false)} onSent={() => { setAdding(false); changed(); }} />;
  return (
    <Modal title={`${t('tm_members')}: ${label({ ar: team.nameAr, en: team.nameEn })}`} onClose={onClose} wide>
      <div className="stack">
        <p className="muted" style={{ margin: 0 }}>{t('tm_hint')}</p>
        {team.active && <div><button type="button" className="btn btn--primary" onClick={() => setAdding(true)}>+ {t('tm_add')}</button></div>}
        <ErrorBox error={error} />
        <Loading state={list}>
          {(d) => (!d.items.length ? <p className="empty">{t('tm_empty')}</p> : (
            <ul className="pick-list">
              {d.items.map((e) => (
                <li key={e._id}>
                  <span><strong>{e.nameAr}</strong><br /><small className="muted">{e.employeeNo} · {en('role', e.user?.role)}{e.jobTitle ? ` · ${e.jobTitle}` : ''}</small></span>
                  <span className="row">
                    <select aria-label={`${t('tm_moveTo')} ${e.nameAr}`} value="" disabled={busy || !others.length} onChange={(ev) => ev.target.value && move(e, ev.target.value)}>
                      <option value="">{t('tm_moveTo')}</option>
                      {others.map((x) => <option key={x._id} value={x._id}>{label({ ar: x.nameAr, en: x.nameEn })}</option>)}
                    </select>
                    <button type="button" className="btn btn--small btn--ghost" disabled={busy} onClick={() => window.confirm(t('tm_removeConfirm')) && move(e, null)}>{t('tm_remove')}</button>
                  </span>
                </li>
              ))}
            </ul>
          ))}
        </Loading>
        <div className="row"><button type="button" className="btn btn--ghost" onClick={onClose}>{t('close')}</button></div>
      </div>
    </Modal>
  );
}

function OrgForm({ kind, item, departments, onClose, onSaved }) {
  const { t, label } = useI18n();
  const [f, setF] = useState({ nameAr: item?.nameAr || '', nameEn: item?.nameEn || '', department: item?.department?._id || '', leader: item?.leader?._id || '', active: item ? item.active : true });
  const { busy, error, run } = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e });
  const base = kind === 'team' ? '/api/v2/teams' : '/api/v2/departments';
  const submit = (e) => {
    e.preventDefault();
    const body = { ...f, department: f.department || null, leader: f.leader || null, __v: item?.__v };
    run(() => api(item ? `${base}/${item._id}` : base, { method: item ? 'PUT' : 'POST', body })).then(onSaved).catch(() => {});
  };
  return (
    <Modal title={kind === 'team' ? (item ? t('edit') : t('newTeam')) : (item ? t('edit') : t('newDepartment'))} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <Field label={t('nameAr')}><input required value={f.nameAr} onChange={set('nameAr')} /></Field>
        <Field label={t('nameEn')}><input dir="ltr" value={f.nameEn} onChange={set('nameEn')} /></Field>
        {kind === 'team' && (
          <>
            <Field label={t('department')}><select value={f.department} onChange={set('department')}><option value="">{t('none')}</option>{departments.map((d) => <option key={d._id} value={d._id}>{label({ ar: d.nameAr, en: d.nameEn })}</option>)}</select></Field>
            <Field label={t('leader')}><StaffSelect value={f.leader} onChange={set('leader')} allowEmpty /></Field>
          </>
        )}
        <label className="check"><input type="checkbox" checked={f.active} onChange={set('active')} /> {t('active')}</label>
        <ErrorBox error={error} />
        <div className="row"><button className="btn btn--primary" disabled={busy}>{t('save')}</button><button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button></div>
      </form>
    </Modal>
  );
}

