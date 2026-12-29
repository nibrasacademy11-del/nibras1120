// Customer sign-in accounts: customer service and the owner find a customer's account and give a
// temporary password when the customer forgot theirs (they choose a new one when they sign in).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, pickMessage } from '../api.js';
import { useManagement } from '../auth.jsx';
import { useI18n } from '../i18n.jsx';
import { Field, Loading, Modal, Pager, Pill, useLoad, useTyped } from '../components/ui.jsx';
import PasswordDialog, { CopyButton } from '../components/AccountPassword.jsx';
import DeleteCustomer from '../components/DeleteCustomer.jsx';

// The temporary password, ready to read or copy to the customer, until they choose their own
export function TempPassword({ value }) {
  if (!value) return null;
  return (
    <span className="temp-pass-inline">
      <code dir="ltr">{value}</code>
      <CopyButton value={value} small />
    </span>
  );
}

// The customer's website account inside their file (16 Nov 2026). From 1 Dec 2026 every employee
// who opens the file sees it, the one who can edit the file opens the account and gives the
// temporary password, which stays shown here until the customer chooses their own.
export function AccountCard({ customerId }) {
  const { t, fmtDay, fmtDate, lang } = useI18n();
  const state = useLoad(`/api/v2/customers/${customerId}/account`);
  const [ask, setAsk] = useState(false);
  const [create, setCreate] = useState(null);
  const [password, setPassword] = useState(null);
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (url, body) => {
    setBusy(true);
    setError('');
    try {
      const r = await api(url, { method: 'POST', body });
      setDone(r);
      setAsk(false);
      setCreate(null);
      state.reload();
    } catch (e) {
      setError(pickMessage(e.message, lang));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card">
      <h2>{t('ca_card')}</h2>
      <Loading state={state}>
        {(d) => {
          const u = d.account;
          if (!u) {
            return (
              <>
                <p className="muted">{t('ca_noAccount')}</p>
                {d.canCreate && <button type="button" className="btn btn--primary" onClick={() => { setError(''); setCreate({ email: d.email || '', password: '' }); }}>{t('ca_create')}</button>}
              </>
            );
          }
          return (
            <>
              <div className="info-grid">
                <div className="info"><small>{t('wsEmail')}</small><div dir="ltr">{u.email}</div></div>
                <div className="info"><small>{t('status')}</small><div>
                  {u.status === 'disabled' ? <Pill tone="muted">{t('inactive')}</Pill>
                    : u.mustChangePassword ? <Pill tone="warn">{t('ca_temporary')}</Pill>
                      : u.emailVerifiedAt ? <Pill tone="ok">{t('ca_verified')}</Pill> : <Pill tone="muted">{t('ca_notVerified')}</Pill>}
                </div></div>
                <div className="info"><small>{t('registeredAt')}</small><div>{fmtDay(u.createdAt)}</div></div>
                <div className="info"><small>{t('ca_lastLogin')}</small><div>{u.lastLoginAt ? fmtDate(u.lastLoginAt) : '—'}</div></div>
                {u.tempPassword && <div className="info"><small>{t('ca_tempNow')}</small><div><TempPassword value={u.tempPassword} /></div></div>}
              </div>
              {u.tempPassword && <p className="muted"><small>{t('ca_tempNowHint')}</small></p>}
              {!u.tempPassword && !u.mustChangePassword && !d.canSetPassword && <p className="muted"><small>{t('ca_ownPassword')}</small></p>}
              {u.status !== 'disabled' && (d.canReset || d.canSetPassword) && (
                <div className="row" style={{ marginTop: 12 }}>
                  {d.canSetPassword && <button type="button" className="btn btn--primary btn--small" onClick={() => setPassword(u)}>{t('pw_title')}</button>}
                  {d.canReset && <button type="button" className="btn btn--ghost btn--small" onClick={() => { setError(''); setAsk(true); }}>{t('ca_reset')}</button>}
                </div>
              )}
              {ask && (
                <Modal title={t('ca_reset')} onClose={() => setAsk(false)}>
                  <p>{t('ca_confirm').replace('{name}', u.name).replace('{email}', u.email)}</p>
                  {error && <div className="alert alert--error">{error}</div>}
                  <div className="row">
                    <button type="button" className="btn btn--primary" disabled={busy} onClick={() => run(`/api/v2/customer-accounts/${u._id}/reset-password`).then(() => setDone((x) => x && { ...x, name: u.name }))}>{t('ca_reset')}</button>
                    <button type="button" className="btn btn--ghost" onClick={() => setAsk(false)}>{t('cancel')}</button>
                  </div>
                </Modal>
              )}
            </>
          );
        }}
      </Loading>
      {password && <PasswordDialog user={password} onClose={() => setPassword(null)} onSaved={state.reload} />}
      {create && (
        <Modal title={t('ca_create')} onClose={() => setCreate(null)}>
          <p className="muted">{t('ca_createHint')}</p>
          <form className="form-grid" onSubmit={(e) => { e.preventDefault(); run(`/api/v2/customers/${customerId}/account`, { email: create.email.trim(), password: create.password.trim() }); }}>
            <Field label={t('wsEmail')} wide><input type="email" dir="ltr" required maxLength={200} value={create.email} onChange={(e) => setCreate({ ...create, email: e.target.value })} /></Field>
            <Field label={t('ca_password')} hint={t('ca_passwordHint')} wide><input type="text" dir="ltr" minLength={8} maxLength={64} autoComplete="off" value={create.password} onChange={(e) => setCreate({ ...create, password: e.target.value })} /></Field>
            {error && <div className="alert alert--error wide">{error}</div>}
            <div className="row wide">
              <button type="submit" className="btn btn--primary" disabled={busy}>{t('ca_create')}</button>
              <button type="button" className="btn btn--ghost" onClick={() => setCreate(null)}>{t('cancel')}</button>
            </div>
          </form>
        </Modal>
      )}
      {done && (
        <Modal title={t('ca_doneTitle')} onClose={() => setDone(null)}>
          <p>{t('ca_doneText2').replace('{name}', done.name || '')}</p>
          <p className="temp-password" dir="ltr"><strong>{done.password}</strong></p>
          <p className="muted"><small dir="ltr">{done.email}</small></p>
          <div className="alert alert--warn">{t('ca_doneNote')}</div>
          <div className="row"><CopyButton value={done.password} /><button type="button" className="btn btn--ghost" onClick={() => setDone(null)}>{t('close')}</button></div>
        </Modal>
      )}
    </section>
  );
}

export default function CustomerAccounts() {
  const { t, fmtDay, lang } = useI18n();
  const manages = useManagement();
  const [password, setPassword] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const state = useLoad(`/api/v2/customer-accounts?page=${page}&q=${encodeURIComponent(search)}`);
  useTyped(q, (v) => { setPage(1); setSearch(v); });
  const [ask, setAsk] = useState(null);
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const reset = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await api(`/api/v2/customer-accounts/${ask._id}/reset-password`, { method: 'POST' });
      setDone({ ...r, name: ask.name });
      setAsk(null);
      state.reload();
    } catch (e) {
      setError(pickMessage(e.message, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <h1 className="page-title">{t('ca_title')}</h1>
      </div>
      <p className="muted">{t('ca_hint')}</p>
      <form className="row" onSubmit={(e) => { e.preventDefault(); setPage(1); setSearch(q.trim()); }}>
        <input className="grow" placeholder={t('ca_search')} value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="submit" className="btn btn--primary">{t('search')}</button>
      </form>
      <section className="card">
        <Loading state={state}>
          {(d) => (
            <>
              <p className="muted"><small>{t('ca_total').replace('{n}', d.total)}</small></p>
              {!d.items.length ? <p className="empty">{t('ca_none')}</p> : (
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>{t('name')}</th><th>{t('wsEmail')}</th><th>{t('registeredAt')}</th><th>{t('ca_lastLogin')}</th><th>{t('status')}</th><th>{t('ca_tempNow')}</th><th /></tr></thead>
                    <tbody>{d.items.map((u) => (
                      <tr key={u._id}>
                        <td>
                          {u.customer ? <Link to={`/customers/${u.customer._id}`}>{u.name}</Link> : u.name}
                          {u.customer && <><br /><small className="muted" dir="ltr">{u.customer.customerNo}</small></>}
                          {u.phone && <><br /><small className="muted" dir="ltr">{u.phone}</small></>}
                        </td>
                        <td dir="ltr">{u.email}</td>
                        <td>{fmtDay(u.createdAt)}</td>
                        <td>{u.lastLoginAt ? fmtDay(u.lastLoginAt) : '—'}</td>
                        <td>
                          {u.status === 'disabled' ? <Pill tone="muted">{t('inactive')}</Pill>
                            : u.mustChangePassword ? <Pill tone="warn">{t('ca_temporary')}</Pill>
                              : u.emailVerifiedAt ? <Pill tone="ok">{t('ca_verified')}</Pill>
                                : <Pill tone="muted">{t('ca_notVerified')}</Pill>}
                        </td>
                        <td>{u.tempPassword ? <TempPassword value={u.tempPassword} /> : '—'}</td>
                        <td>
                          <div className="row">
                            {u.status !== 'disabled' && manages && <button type="button" className="btn btn--small btn--ghost" onClick={() => setPassword(u)}>{t('pw_title')}</button>}
                            {u.status !== 'disabled' && <button type="button" className="btn btn--small btn--ghost" onClick={() => { setError(''); setAsk(u); }}>{t('ca_reset')}</button>}
                            {manages && <button type="button" className="btn btn--small btn--ghost btn--danger-text" onClick={() => setRemoving(u)}>{t('dc_short')}</button>}
                          </div>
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

      {password && <PasswordDialog user={password} onClose={() => setPassword(null)} onSaved={state.reload} />}
      {removing && <DeleteCustomer customer={removing.customer ? { id: removing.customer._id } : null} account={{ id: removing._id, email: removing.email, name: removing.name }} onClose={() => setRemoving(null)} onDone={() => { setRemoving(null); state.reload(); }} />}
      {ask && (
        <Modal title={t('ca_reset')} onClose={() => setAsk(null)}>
          <p>{t('ca_confirm').replace('{name}', ask.name).replace('{email}', ask.email)}</p>
          {error && <div className="alert alert--error">{error}</div>}
          <div className="row">
            <button type="button" className="btn btn--primary" disabled={busy} onClick={reset}>{t('ca_reset')}</button>
            <button type="button" className="btn btn--ghost" onClick={() => setAsk(null)}>{t('cancel')}</button>
          </div>
        </Modal>
      )}

      {done && (
        <Modal title={t('ca_doneTitle')} onClose={() => setDone(null)}>
          <p>{t('ca_doneText').replace('{name}', done.name)}</p>
          <p className="temp-password" dir="ltr"><strong>{done.password}</strong></p>
          <p className="muted"><small dir="ltr">{done.email}</small></p>
          <div className="alert alert--warn">{t('ca_doneNote')}</div>
          <div className="row">
            <CopyButton value={done.password} />
            <button type="button" className="btn btn--ghost" onClick={() => setDone(null)}>{t('close')}</button>
          </div>
        </Modal>
      )}
    </>
  );
}
