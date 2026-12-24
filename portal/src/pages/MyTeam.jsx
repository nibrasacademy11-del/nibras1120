import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useI18n } from '../i18n.jsx';
import { ErrorBox, Field, Loading, Modal, Pill, useAction, useLiveSearch, useLoad } from '../components/ui.jsx';

// The team leader's page: their team (work facts only), inviting new members, and the
// invitations they sent. The owner and HR also approve accepted invitations here.

const TONE = { pending: 'gold', accepted: 'info', active: 'ok', rejected: 'muted', expired: 'muted', cancelled: 'muted', declined: 'warn' };

export default function MyTeam() {
  const { t } = useI18n();
  const { can, me } = useAuth();
  const team = useLoad(can('teams.view', 'team') ? '/api/v2/my-team' : null);
  const invites = useLoad(can('teams.invite', 'team') ? '/api/v2/team-invitations' : null);
  const [inviting, setInviting] = useState(false);
  const [adding, setAdding] = useState(false);
  const joins = useLoad(can('teams.invite', 'team') ? '/api/v2/team-join-requests' : null);
  const [sent, setSent] = useState(null);
  return (
    <>
      <div className="page-head">
        <h1 className="page-title">{t(me.user.role === 'team_manager' ? 'mt_teams' : 'mt_title')}</h1>
        {can('teams.invite', 'team') && (
          <div className="row">
            <button type="button" className="btn btn--primary" onClick={() => setAdding(true)}>+ {t('jr_add')}</button>
            <button type="button" className="btn btn--ghost" onClick={() => setInviting(true)}>+ {t('mt_invite')}</button>
          </div>
        )}
      </div>
      {can('teams.view', 'team') && (
        <Loading state={team}>
          {(d) => (
            <>
              {d.teams.length === 0 && (can('teams.view', 'all')
                ? <p className="card empty">{t('mt_allTeamsHint')} <Link to="/teams">{t('teams')}</Link></p>
                : <p className="card empty">{t(me.user.role === 'team_manager' ? 'mt_noTeams' : 'mt_noTeam')}</p>)}
              {d.teams.map((tm) => (
                <section key={tm._id} className="card">
                  <div className="card-head">
                    <h2>{tm.nameAr}</h2>
                    <span className="muted">{tm.department && `${tm.department} · `}{t('mt_leader')}: <strong>{tm.leader || '—'}</strong>{tm.manager && <> · {t('tmg_manager')}: <strong>{tm.manager}</strong></>}</span>
                  </div>
                  <div className="table-wrap">
                    <table className="table">
                      <thead><tr><th>{t('name')}</th><th>{t('jobTitle')}</th><th>{t('mt_openTasks')}</th><th>{t('mt_overdue')}</th><th>{t('mt_doneMonth')}</th><th>{t('mt_attendance')}</th><th>{t('mt_review')}</th></tr></thead>
                      <tbody>{d.members.filter((m) => String(m.team) === String(tm._id)).map((m) => (
                        <tr key={m.user}>
                          <td><strong>{m.name}</strong>{m.isMe && <> <Pill tone="gold">{t('mt_you')}</Pill></>}<br /><small className="muted">{m.employeeNo}</small></td>
                          <td>{m.jobTitle || '—'}</td>
                          <td>{m.tasks.open}</td>
                          <td className={m.tasks.overdue ? 'late' : ''}>{m.tasks.overdue}</td>
                          <td>{m.tasks.doneMonth}</td>
                          <td>{m.attendanceRate === null || m.attendanceRate === undefined ? '—' : `${m.attendanceRate}%`}</td>
                          <td>{m.review ? (m.review.average ? `${m.review.average} / 5` : t(`rv_st_${m.review.status}`)) : '—'}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                  <p className="muted" style={{ margin: '10px 0 0' }}><small>{t('mt_privacy')}</small></p>
                </section>
              ))}
            </>
          )}
        </Loading>
      )}
      {can('teams.invite', 'team') && (
        <section className="card">
          <h2>{t('jr_title')}</h2>
          <Loading state={joins}>
            {(d) => <JoinRequests items={d.items} onChange={joins.reload} />}
          </Loading>
        </section>
      )}
      {can('teams.invite', 'team') && (
        <section className="card">
          <h2>{t('mt_invitations')}</h2>
          <Loading state={invites}>
            {(d) => <Invitations items={d.items} policy={d.policy} onChange={invites.reload} />}
          </Loading>
        </section>
      )}
      {adding && <AddExisting onClose={() => setAdding(false)} onSent={() => { setAdding(false); joins.reload(); }} />}
      {inviting && <InviteDialog onClose={() => setInviting(false)} onSent={(r) => { setInviting(false); setSent(r); invites.reload(); }} />}
      {sent && <SentDialog sent={sent} onClose={() => setSent(null)} />}
    </>
  );
}

function Invitations({ items, policy, onChange }) {
  const { t, fmtDate } = useI18n();
  const { can } = useAuth();
  const { busy, error, run } = useAction();
  const [sent, setSent] = useState(null);
  const act = (inv, what, body) => run(async () => { const r = await api(`/api/v2/team-invitations/${inv._id}/${what}`, { method: 'POST', body }); if (what === 'resend') setSent(r); onChange(); });
  const approver = can('teams.assign', 'all');
  if (!items.length) return <p className="empty">{t('mt_noInvites')}</p>;
  return (
    <>
      {policy === 'approval' && <p className="muted"><small>{t('mt_policyApproval')}</small></p>}
      <ErrorBox error={error} />
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>{t('name')}</th><th>{t('mt_team')}</th><th>{t('status')}</th><th>{t('mt_expires')}</th><th /></tr></thead>
          <tbody>{items.map((i) => (
            <tr key={i._id}>
              <td><strong>{i.name}</strong><br /><small className="muted" dir="ltr">{i.phone}</small>{i.invitedBy?.name && <><br /><small className="muted">{t('mt_by')} {i.invitedBy.name}</small></>}</td>
              <td>{i.team?.nameAr}</td>
              <td><Pill tone={TONE[i.status]}>{t(`mt_st_${i.status}`)}</Pill>{i.decisionNote && <><br /><small className="muted">{i.decisionNote}</small></>}</td>
              <td className="nowrap">{i.status === 'pending' ? fmtDate(i.expiresAt) : '—'}</td>
              <td className="actions">
                {['pending', 'expired'].includes(i.status) && <button type="button" className="btn btn--small" disabled={busy} onClick={() => act(i, 'resend')}>{t('mt_resend')}</button>}
                {['pending', 'accepted'].includes(i.status) && <button type="button" className="btn btn--small btn--ghost" disabled={busy} onClick={() => window.confirm(t('mt_cancelConfirm')) && act(i, 'cancel', {})}>{t('cancel')}</button>}
                {i.status === 'accepted' && approver && <button type="button" className="btn btn--small btn--primary" disabled={busy} onClick={() => act(i, 'approve')}>{t('mt_approve')}</button>}
                {i.status === 'accepted' && approver && <button type="button" className="btn btn--small btn--danger" disabled={busy} onClick={() => { const reason = window.prompt(t('mt_declineReason')); if (reason) act(i, 'decline', { reason }); }}>{t('mt_decline')}</button>}
              </td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {sent && <SentDialog sent={sent} onClose={() => setSent(null)} />}
    </>
  );
}

const JR_TONE = { pending: 'gold', accepted: 'ok', rejected: 'muted', cancelled: 'muted', expired: 'muted', void: 'muted' };

// The requests sent to employees already on the staff
function JoinRequests({ items, onChange }) {
  const { t, fmtDate } = useI18n();
  const { busy, error, run } = useAction();
  if (!items.length) return <p className="empty">{t('jr_none')}</p>;
  return (
    <>
      <ErrorBox error={error} />
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>{t('name')}</th><th>{t('mt_team')}</th><th>{t('status')}</th><th>{t('mt_expires')}</th><th /></tr></thead>
          <tbody>{items.map((j) => (
            <tr key={j._id}>
              <td><strong>{j.employee?.nameAr}</strong><br /><small className="muted">{j.employee?.employeeNo}{j.employee?.jobTitle ? ` · ${j.employee.jobTitle}` : ''}</small>{j.invitedBy?.name && <><br /><small className="muted">{t('mt_by')} {j.invitedBy.name}</small></>}</td>
              <td>{j.team?.nameAr}</td>
              <td><Pill tone={JR_TONE[j.status]}>{t(`jr_st_${j.status}`)}</Pill></td>
              <td className="nowrap">{j.status === 'pending' ? fmtDate(j.expiresAt) : '—'}</td>
              <td className="actions">{j.status === 'pending' && <button type="button" className="btn btn--small btn--ghost" disabled={busy} onClick={() => window.confirm(t('jr_cancelConfirm')) && run(async () => { await api(`/api/v2/team-join-requests/${j._id}/cancel`, { method: 'POST', body: {} }); onChange(); })}>{t('cancel')}</button>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

// Add someone already on the staff: search while typing and pick. A team leader sends a request to
// someone in no team; the owner and the general manager add or move anyone at once.
export function AddExisting({ onClose, onSent, fixedTeam }) {
  const { t } = useI18n();
  const { can } = useAuth();
  const direct = can('teams.assign', 'all');
  const teams = useLoad('/api/v2/team-invitations/teams');
  const [team, setTeam] = useState(fixedTeam ? fixedTeam._id : '');
  const search = useLiveSearch((q) => `/api/v2/team-join-requests/available?q=${encodeURIComponent(q)}`);
  const { busy, error, run } = useAction();
  const send = (p) => run(async () => { await api('/api/v2/team-join-requests', { method: 'POST', body: { employee: p.employee, team: team || undefined } }); onSent(); });
  const many = teams.data && teams.data.items.length > 1;
  return (
    <Modal title={fixedTeam ? `${t('tm_add')}: ${fixedTeam.nameAr}` : t('jr_add')} onClose={onClose}>
      <div className="stack">
        <p className="muted" style={{ margin: 0 }}>{t(direct ? 'tm_addHint' : 'jr_hint')}</p>
        {!fixedTeam && <Loading state={teams}>
          {(d) => (d.items.length > 1 ? (
            <Field label={t('mt_team')}><select required value={team} onChange={(e) => setTeam(e.target.value)}><option value="">—</option>{d.items.map((x) => <option key={x._id} value={x._id}>{x.nameAr}</option>)}</select></Field>
          ) : d.items.length === 1 ? <p style={{ margin: 0 }}><strong>{t('mt_team')}:</strong> {d.items[0].nameAr}</p> : <p className="alert alert--warn">{t('mt_noTeamToInvite')}</p>)}
        </Loading>}
        <label className="smart-search__box">
          <span className="smart-search__icon" aria-hidden="true">⌕</span>
          <input type="search" autoFocus autoComplete="off" value={search.q} onChange={(e) => search.setQ(e.target.value)} placeholder={t('jr_placeholder')} />
        </label>
        {search.loading && <small className="muted">{t('loading')}</small>}
        {search.error && <div className="alert alert--error">{search.error}</div>}
        {search.items && !search.loading && !search.items.length && <p className="muted" style={{ margin: 0 }}>{t(direct ? 'tm_noMatch' : 'jr_noMatch')}</p>}
        {search.items && search.items.length > 0 && (
          <ul className="pick-list">
            {search.items.map((p) => (
              <li key={p.employee}>
                <span>
                  <strong>{p.name}</strong> {p.close && <Pill tone="gold">{t('ss_close')}</Pill>}<br />
                  <small className="muted">{p.employeeNo}{p.jobTitle ? ` · ${p.jobTitle}` : ''}{p.phoneEnd ? <> · <span dir="ltr">…{p.phoneEnd}</span></> : null}</small>
                  {direct && <><br /><small className="muted">{p.team ? `${t('tm_now')} ${p.team.nameAr}` : t('tm_noTeam')}</small></>}
                  {p.pending && <><br /><small className="muted">{t('jr_hasOpen')} {p.pending.team}</small></>}
                </span>
                <button type="button" className="btn btn--small btn--primary" disabled={busy || (!direct && !!p.pending) || (many && !team) || (!!p.team && p.team._id === team)} onClick={() => send(p).catch(() => {})}>{direct ? (p.team ? (p.team._id === team ? t('tm_here') : t('tm_moveHere')) : t('tm_addHere')) : t('jr_send')}</button>
              </li>
            ))}
          </ul>
        )}
        <ErrorBox error={error} />
        <div className="row"><button type="button" className="btn btn--ghost" onClick={onClose}>{t('close')}</button></div>
      </div>
    </Modal>
  );
}

function InviteDialog({ onClose, onSent }) {
  const { t } = useI18n();
  const teams = useLoad('/api/v2/team-invitations/teams');
  const [f, setF] = useState({ name: '', phone: '', email: '', jobTitle: '', team: '' });
  const { busy, error, run } = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const send = (e) => { e.preventDefault(); run(async () => onSent(await api('/api/v2/team-invitations', { method: 'POST', body: { ...f, team: f.team || undefined } }))); };
  return (
    <Modal title={t('mt_invite')} onClose={onClose}>
      <form className="stack" onSubmit={send}>
        <p className="muted" style={{ margin: 0 }}>{t('mt_inviteHint')}</p>
        <Loading state={teams}>
          {(d) => (d.items.length > 1 ? (
            <Field label={t('mt_team')}><select required value={f.team} onChange={set('team')}><option value="">—</option>{d.items.map((x) => <option key={x._id} value={x._id}>{x.nameAr}</option>)}</select></Field>
          ) : d.items.length === 1 ? <p><strong>{t('mt_team')}:</strong> {d.items[0].nameAr}</p> : <p className="alert alert--warn">{t('mt_noTeamToInvite')}</p>)}
        </Loading>
        <Field label={t('mt_fullName')}><input required minLength={3} value={f.name} onChange={set('name')} /></Field>
        <Field label={t('phone')}><input required dir="ltr" inputMode="tel" value={f.phone} onChange={set('phone')} /></Field>
        <Field label={t('mt_emailOptional')}><input type="email" dir="ltr" value={f.email} onChange={set('email')} /></Field>
        <Field label={t('jobTitle')}><input value={f.jobTitle} onChange={set('jobTitle')} /></Field>
        <ErrorBox error={error} />
        <div className="row"><button className="btn btn--primary" disabled={busy}>{t('mt_send')}</button><button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button></div>
      </form>
    </Modal>
  );
}

// The link and the WhatsApp message, shown once after sending
function SentDialog({ sent, onClose }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(sent.message); setCopied(true); } catch { /* not allowed */ } };
  return (
    <Modal title={t('mt_sentTitle')} onClose={onClose}>
      <div className="stack">
        <div className="alert alert--ok" style={{ margin: 0 }}>{sent.emailed ? t('mt_emailed') : t('mt_notEmailed')}</div>
        <p className="muted" style={{ margin: 0 }}>{t('mt_sendHint')}</p>
        <textarea readOnly rows={4} value={sent.message} className="code-box" />
        <div className="row">
          <a className="btn btn--wa" href={sent.whatsapp} target="_blank" rel="noreferrer">{t('mt_whatsapp')}</a>
          <button type="button" className="btn btn--ghost" onClick={copy}>{copied ? `✓ ${t('mt_copied')}` : t('mt_copy')}</button>
          <button type="button" className="btn btn--ghost" onClick={onClose}>{t('close')}</button>
        </div>
      </div>
    </Modal>
  );
}
