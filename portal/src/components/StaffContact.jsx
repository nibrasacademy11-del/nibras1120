// The staff member's own contact ways (9 Dec 2026): their WhatsApp number, which customers who came
// through their link reach from the website, and (team leaders and above) their own mailbox, used
// to email customers from the portal under their own name.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, pickMessage } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useI18n } from '../i18n.jsx';
import { ErrorBox, Field, Loading, Modal, Pill, useLoad } from './ui.jsx';

function WhatsappForm({ value, onSaved }) {
  const { t, lang } = useI18n();
  const [number, setNumber] = useState(value || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setError(''); setDone(false);
    try {
      const r = await api('/api/v2/me/whatsapp', { method: 'PUT', body: { whatsapp: number } });
      setNumber(r.whatsapp); setDone(true); onSaved();
    } catch (err) { setError(pickMessage(err.message, lang)); }
    setBusy(false);
  };
  return (
    <form onSubmit={save} className="stack">
      <Field label={t('sc_waLabel')} hint={t('sc_waHint')}>
        <input dir="ltr" inputMode="tel" placeholder="201001234567" value={number} onChange={(e) => { setNumber(e.target.value); setDone(false); }} />
      </Field>
      <ErrorBox error={error} />
      <div className="row">
        <button type="submit" className="btn btn--primary btn--small" disabled={busy}>{t('save')}</button>
        {done && <Pill tone="ok">{t('sc_saved')}</Pill>}
        {value && <a className="btn btn--wa btn--small" href={`https://wa.me/${value}`} target="_blank" rel="noreferrer">{t('sc_waTry')}</a>}
      </div>
    </form>
  );
}

function MailboxForm({ d, onSaved }) {
  const { t, lang, fmtDate } = useI18n();
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const connect = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await api('/api/v2/me/mailbox', { method: 'PUT', body: { address, password } });
      setPassword(''); onSaved();
    } catch (err) { setError(pickMessage(err.message, lang)); }
    setBusy(false);
  };
  const disconnect = async () => {
    setBusy(true); setError('');
    try { await api('/api/v2/me/mailbox', { method: 'DELETE' }); onSaved(); } catch (err) { setError(pickMessage(err.message, lang)); }
    setBusy(false);
  };
  if (d.mailbox) {
    return (
      <div className="stack">
        <div className="info-grid">
          <div className="info"><small>{t('sc_mailConnected')}</small><div dir="ltr"><strong>{d.mailbox.address}</strong></div><small className="muted">{d.mailbox.mode === 'alias' ? t('sc_mailModeAlias') : t('sc_mailModeBox')}</small></div>
          <div className="info"><small>{t('sc_mailSince')}</small><div>{fmtDate(d.mailbox.connectedAt)}</div></div>
        </div>
        <p className="muted"><small>{t('sc_mailUse')}</small></p>
        <ErrorBox error={error} />
        <div className="row"><button type="button" className="btn btn--ghost btn--small" disabled={busy} onClick={disconnect}>{t('sc_mailDisconnect')}</button></div>
      </div>
    );
  }
  return (
    <form onSubmit={connect} className="stack" autoComplete="off">
      <p className="muted"><small>{t('sc_mailHint').replace('{domain}', d.domain)}</small></p>
      <Field label={t('sc_mailAddress')}><input dir="ltr" type="email" placeholder={`name@${d.domain}`} value={address} onChange={(e) => setAddress(e.target.value)} required /></Field>
      <Field label={t('sc_mailPassword')} hint={t('sc_mailPasswordHint')}><input dir="ltr" type="password" autoComplete="new-password" value={password} placeholder={t('sc_mailPasswordOptional')} onChange={(e) => setPassword(e.target.value)} /></Field>
      <ErrorBox error={error} />
      <div className="row"><button type="submit" className="btn btn--primary btn--small" disabled={busy}>{busy ? t('sc_mailChecking') : t('sc_mailConnect')}</button></div>
    </form>
  );
}

export default function StaffContactCard() {
  const { t } = useI18n();
  const state = useLoad('/api/v2/me/contact');
  return (
    <section className="card">
      <h2>{t('sc_title')}</h2>
      <Loading state={state}>
        {(d) => (
          <div className={d.canMailbox ? 'grid grid--2' : ''}>
            <div>
              <h3>{t('sc_waTitle')}</h3>
              <WhatsappForm value={d.whatsapp} onSaved={state.reload} />
            </div>
            {d.canMailbox && (
              <div>
                <h3>{t('sc_mailTitle')}</h3>
                <MailboxForm d={d} onSaved={state.reload} />
              </div>
            )}
          </div>
        )}
      </Loading>
    </section>
  );
}

const MAIL_ROLES = ['super_admin', 'assistant', 'team_manager', 'team_leader'];

// "Email" on the customer file: team leaders and above, when the customer has an email
export function EmailButton({ c }) {
  const { t } = useI18n();
  const { me } = useAuth();
  const [open, setOpen] = useState(false);
  if (!MAIL_ROLES.includes(me?.user?.role) || !c.permissions?.sections?.contact || !c.contact?.email) return null;
  return (
    <>
      <button type="button" className="btn btn--ghost" onClick={() => setOpen(true)}>{t('sc_emailBtn')}</button>
      {open && <EmailDialog c={c} onClose={() => setOpen(false)} />}
    </>
  );
}

function EmailDialog({ c, onClose }) {
  const { t, lang } = useI18n();
  const mine = useLoad('/api/v2/me/contact');
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null);
  const send = async () => {
    setBusy(true); setError('');
    try { setSent(await api(`/api/v2/customers/${c.id}/email`, { method: 'POST', body: { subject, text } })); } catch (e) { setError(pickMessage(e.message, lang)); }
    setBusy(false);
  };
  return (
    <Modal title={`${t('sc_emailTitle')}: ${c.nameAr}`} onClose={onClose}>
      <Loading state={mine}>
        {(d) => (sent ? (
          <div className="stack">
            <p>{t('sc_emailSent')} <span dir="ltr">{sent.to}</span></p>
            <div className="row"><button type="button" className="btn btn--primary" onClick={onClose}>{t('sc_close')}</button></div>
          </div>
        ) : !d.mailbox ? (
          <div className="stack">
            <p>{t('sc_emailNoMailbox')}</p>
            <div className="row"><Link className="btn btn--primary" to="/my-profile">{t('sc_emailGoConnect')}</Link><button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button></div>
          </div>
        ) : (
          <div className="stack">
            <div className="info-grid">
              <div className="info"><small>{t('sc_emailFrom')}</small><div dir="ltr">{d.mailbox.address}</div></div>
              <div className="info"><small>{t('sc_emailTo')}</small><div dir="ltr">{c.contact.email}</div></div>
            </div>
            <Field label={t('sc_emailSubject')}><input value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} /></Field>
            <Field label={t('sc_emailText')} hint={t('sc_emailSign')}><textarea rows={8} maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} /></Field>
            <ErrorBox error={error} />
            <div className="row">
              <button type="button" className="btn btn--primary" disabled={busy || !subject.trim() || !text.trim()} onClick={send}>{busy ? t('sc_emailSending') : t('sc_emailSend')}</button>
              <button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button>
            </div>
          </div>
        ))}
      </Loading>
    </Modal>
  );
}
