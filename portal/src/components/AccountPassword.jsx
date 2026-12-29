// The password of any account, for the owner and the general manager (29 Dec 2026): read the one that
// was given, or give a new one of their choice. A password the person chose alone cannot be shown.
import { useState } from 'react';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { ErrorBox, Field, Modal, useAction } from './ui.jsx';

export function CopyButton({ value, small, label }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { setCopied(false); }
  };
  return <button type="button" className={`btn ${small ? 'btn--ghost btn--small' : 'btn--primary'}`} onClick={copy}>{copied ? t('ca_copied') : label || t('ca_copy')}</button>;
}

// Easy to read aloud: no 0/O, 1/l/I
const LETTERS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const suggest = () => [...crypto.getRandomValues(new Uint8Array(10))].map((n) => LETTERS[n % LETTERS.length]).join('');

export default function PasswordDialog({ user, onClose, onSaved }) {
  const { t, fmtDate } = useI18n();
  const [now, setNow] = useState(null);
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [mustChange, setMustChange] = useState(false);
  const [done, setDone] = useState(null);
  const look = useAction();
  const save = useAction();
  const id = user.id || user._id;

  const show = async () => {
    try { setNow(await look.run(() => api(`/api/v2/users/${id}/password/show`, { method: 'POST' }))); } catch { /* shown below the button */ }
  };
  const submit = async (e) => {
    e.preventDefault();
    try {
      const r = await save.run(() => api(`/api/v2/users/${id}/password`, { method: 'POST', body: { password: password.trim(), mustChange } }));
      setDone({ ...r, password: password.trim() });
      if (onSaved) onSaved();
    } catch { /* shown in the form */ }
  };

  if (done) {
    return (
      <Modal title={t('pw_doneTitle')} onClose={onClose}>
        <p>{t('pw_done').replace('{name}', user.name)}</p>
        <p className="temp-password" dir="ltr"><strong>{done.password}</strong></p>
        <p className="muted"><small dir="ltr">{done.email}</small></p>
        <p className="muted">{t(done.mustChange ? 'pw_doneMust' : 'pw_doneKeep')}</p>
        <div className="row"><CopyButton value={done.password} /><button type="button" className="btn btn--ghost" onClick={onClose}>{t('close')}</button></div>
      </Modal>
    );
  }
  return (
    <Modal title={`${t('pw_title')}: ${user.name}`} onClose={onClose}>
      <section className="pw-now">
        <div className="pw-now__head">
          <strong>{t('pw_now')}</strong>
          {!now && <button type="button" className="btn btn--small btn--ghost" disabled={look.busy} onClick={show}>{t('pw_show')}</button>}
          {now?.kept && <button type="button" className="btn btn--small btn--ghost" onClick={() => setNow(null)}>{t('pw_hide')}</button>}
        </div>
        {!now && <span className="pw-now__dots" aria-hidden="true">••••••••••</span>}
        {now?.kept && (
          <>
            <span className="temp-pass-inline"><code dir="ltr">{now.password}</code><CopyButton value={now.password} small /></span>
            <small className="muted">{t(now.mustChange ? 'pw_givenTemp' : 'pw_given')}{now.by ? ` · ${now.by}` : ''}{now.at ? ` · ${fmtDate(now.at)}` : ''}</small>
          </>
        )}
        {now && !now.kept && <p className="pw-now__own">{t('pw_own')}</p>}
        <ErrorBox error={look.error} />
      </section>
      <form className="form-grid" onSubmit={submit}>
        <Field label={t('pw_new')} hint={t('pw_newHint')} wide>
          <span className="pw-input">
            <input type={visible ? 'text' : 'password'} dir="ltr" required minLength={8} maxLength={64} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" className="btn btn--small btn--ghost" aria-pressed={visible} onClick={() => setVisible(!visible)}>{t(visible ? 'pw_hide' : 'pw_show')}</button>
            <button type="button" className="btn btn--small btn--ghost" onClick={() => { setPassword(suggest()); setVisible(true); }}>{t('pw_suggest')}</button>
          </span>
        </Field>
        <label className="check field--wide"><input type="checkbox" checked={mustChange} onChange={(e) => setMustChange(e.target.checked)} /><span>{t('pw_must')}</span></label>
        <p className="muted field--wide"><small>{t('pw_effect')}</small></p>
        <div className="field--wide"><ErrorBox error={save.error} /></div>
        <div className="row field--wide">
          <button className="btn btn--primary" disabled={save.busy || password.trim().length < 8}>{save.busy ? t('saving') : t('pw_save')}</button>
          <button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}
