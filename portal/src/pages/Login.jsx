import { useState } from 'react';
import { api, pickMessage } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useI18n } from '../i18n.jsx';

// The email and the password are enough (the code step went with two-factor sign-in, 18 Nov 2026)
export default function Login() {
  const { refresh, zone } = useAuth();
  const { t, lang, toggle } = useI18n();
  const [elsewhere, setElsewhere] = useState('');
  const title = zone === 'staff' ? t('signInStaff') : zone === 'cms' ? t('signInCms') : zone === 'site' ? t('signInCustomer') : t('signInTitle');
  const hint = zone === 'staff' ? t('signInStaffHint') : zone === 'cms' ? t('signInCmsHint') : zone === 'site' ? t('signInCustomerHint') : t('signInHint');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setElsewhere('');
    setBusy(true);
    try {
      await api('/api/auth/login', { method: 'POST', body: { email, password } });
      await refresh();
    } catch (err) {
      if (err.code === 'WRONG_PORTAL' && err.body && err.body.url) setElsewhere(err.body.url);
      setError(pickMessage(err.message, lang));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <form className="login-card" onSubmit={submit}>
        <div className="login-head">
          <img src="/logo.png" alt="" />
          <h1>{title}</h1>
          <p>{hint}</p>
        </div>

        <label className="field">
          {t('email')}
          <input type="email" dir="ltr" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          {t('password')}
          <input type="password" dir="ltr" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>

        {error && <div className="alert alert--error" role="alert">{error}{elsewhere && <div><a className="btn btn--small btn--primary" style={{ marginTop: 8 }} href={elsewhere}>{t('goThere')}</a></div>}</div>}

        <button className="btn btn--primary btn--block" disabled={busy}>{t('signIn')}</button>
        <div className="login-foot">
          <button type="button" className="link" onClick={toggle}>{t('language')}</button>
        </div>
        <div className="login-links">
          <a href={`/pages/${lang}/forgot-password.html`}>{t('forgotPassword')}</a>
          {(zone === 'site' || zone === 'all') && <a href={`/pages/${lang}/register.html`}>{t('createAccount')}</a>}
          {(zone === 'site' || zone === 'all') && <a href={lang === 'en' ? '/en/index.html' : '/'}>{t('website')}</a>}
        </div>
      </form>
    </div>
  );
}
