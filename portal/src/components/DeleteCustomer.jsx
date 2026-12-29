// Deleting a customer for good, or their website account alone: the general manager and the chairman
// (29 Dec 2026). What goes and what stays is shown first, and the number is typed to confirm.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, pickMessage } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { ErrorBox, Field, Loading, Modal, useAction, useLoad } from './ui.jsx';

// customer: { id } of the file, or null for a website account that has none; account: { id, email, name }
export default function DeleteCustomer({ customer, account, start = '', onClose, onDone }) {
  const { t, lang } = useI18n();
  const state = useLoad(customer ? `/api/v2/customers/${customer.id}/deletion` : null);
  const [picked, setWhat] = useState(start);
  const [f, setF] = useState({ reason: '', confirm: '', tell: false });
  const [done, setDone] = useState('');
  const { busy, error, run } = useAction();

  const body = (d) => {
    const acc = d ? d.account : account;
    const choose = !!d && !!acc && !acc.staff;
    const what = choose ? picked : d ? 'all' : 'account';
    const key = d ? d.customerNo : acc.email;
    const typed = f.confirm.trim().toUpperCase() === key.toUpperCase();
    const list = (o) => Object.entries(o).filter(([, n]) => n > 0).map(([k, n]) => t(`dc_n_${k}`).replace('{n}', n));
    const goes = d ? [t('dc_goesFile'), ...(acc && !acc.staff ? [t('dc_goesAccount').replace('{email}', acc.email)] : []), ...list(d.goes)] : [];
    const stays = d ? list(d.stays) : [];
    const to = d ? (what === 'account' ? acc.email : d.email) : acc.email;
    const stopped = what === 'all' && d.waiting.length > 0;
    const submit = (e) => {
      e.preventDefault();
      const url = what === 'account' ? `/api/v2/customer-accounts/${acc.id}/delete` : `/api/v2/customers/${customer.id}/delete`;
      run(() => api(url, { method: 'POST', body: { confirm: f.confirm, reason: f.reason, tellCustomer: f.tell } })).then(() => setDone(what)).catch(() => {});
    };
    return (
      <form className="stack" onSubmit={submit}>
        {choose && (
          <div className="pick-cards" role="radiogroup" aria-label={t('dc_what')}>
            {['all', 'account'].map((k) => (
              <label key={k} className={`pick-card${what === k ? ' on' : ''}`}>
                <input type="radio" name="what" checked={what === k} onChange={() => setWhat(k)} />
                <span><strong>{t(`dc_${k}`)}</strong><small>{t(`dc_${k}Hint`)}</small></span>
              </label>
            ))}
          </div>
        )}
        {what === 'all' && (
          <>
            {acc?.staff && <div className="alert alert--info">{t('dc_staff')}</div>}
            <div className="dc-two">
              <div className="dc-box dc-box--go"><h3>{t('dc_goes')}</h3><ul>{goes.map((x) => <li key={x}>{x}</li>)}</ul></div>
              <div className="dc-box"><h3>{t('dc_stays')}</h3><ul>{(stays.length ? stays : [t('dc_staysNothing')]).map((x) => <li key={x}>{x}</li>)}</ul>{stays.length > 0 && <small className="muted">{t('dc_staysHint')}</small>}</div>
            </div>
            {d.owed.length > 0 && <div className="alert alert--warn">{t('dc_owed').replace('{sum}', d.owed.map((o) => `${o.amount.toLocaleString('en-US')} ${o.currency}`).join(' + '))}</div>}
            {d.waiting.map((w) => <div key={w} className="alert alert--error">{pickMessage(w, lang)} <Link to={`/customers/${customer.id}?tab=financial`} onClick={onClose}>{t('dc_openMoney')}</Link></div>)}
          </>
        )}
        {what === 'account' && <div className="alert alert--info">{t(d ? 'dc_accountOnly' : 'dc_accountAlone').replace('{email}', acc.email)}</div>}
        {what && !stopped && (
          <>
            <Field label={t('dc_reason')}><input required maxLength={300} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
            <Field label={<>{t(d ? 'dc_typeNo' : 'dc_typeEmail')} <strong dir="ltr">{key}</strong></>}><input dir="ltr" autoComplete="off" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></Field>
            {to && <label className="check"><input type="checkbox" checked={f.tell} onChange={(e) => setF({ ...f, tell: e.target.checked })} /> {t('dc_tell')} <bdi dir="ltr" className="muted">{to}</bdi></label>}
            <div className="alert alert--error">{t('dc_forever')}</div>
          </>
        )}
        <ErrorBox error={error} />
        <div className="row">
          {!stopped && <button className="btn btn--danger" disabled={busy || !what || !typed || !f.reason.trim()}>{t('dc_do')}</button>}
          <button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button>
        </div>
      </form>
    );
  };

  if (done) {
    return (
      <Modal title={t('dc_title')} onClose={() => onDone(done)}>
        <div className="stack">
          <div className="alert alert--ok">{t(done === 'all' ? 'dc_doneAll' : 'dc_doneAccount')}</div>
          <div><button type="button" className="btn btn--primary" onClick={() => onDone(done)}>{t('done')}</button></div>
        </div>
      </Modal>
    );
  }
  return (
    <Modal title={`${t('dc_title')}${state.data || account ? `: ${state.data?.name || account.name}` : ''}`} onClose={onClose}>
      {customer ? <Loading state={state}>{body}</Loading> : body(null)}
    </Modal>
  );
}
