import { Link } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { useI18n } from '../i18n.jsx';
import { Loading, useLoad } from '../components/ui.jsx';
import { menuItems } from '../components/navigation.js';
import { Attention } from './OwnerHome.jsx';
import MyDay from './MyDay.jsx';

// The general manager's home (12 Dec 2026): everything the owner can do is one click away, but the
// academy's totals and charts are the owner's only (the server does not send them here either).
export default function ManagerHome() {
  const { me } = useAuth();
  const { t, label, lang } = useI18n();
  const state = useLoad('/api/v2/dashboard');
  const { user } = me;
  const sections = menuItems({ role: user.role }).filter((i) => i.to !== '/');
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('gm_title')}</h1>
          <p className="muted" style={{ margin: 0 }}>{t('welcome')}{lang === 'ar' ? '، ' : ', '}{user.name} · {label(user.roleLabel)}</p>
        </div>
      </div>
      <Loading state={state}>
        {(d) => d.attention && <section className="card"><h2>{t('gm_waiting')}</h2><Attention a={d.attention} /></section>}
      </Loading>
      <MyDay quiet />
      <div className="grid grid--3">
        {sections.map((i) => (
          <section key={i.to} className="card">
            <h2><span aria-hidden="true">{i.icon}</span> {t(i.key)}</h2>
            <div className="quick-links">
              {(i.tabs || [{ to: i.to, key: i.key }]).map((x) => <Link key={x.to} to={x.to} className="btn btn--small btn--ghost">{t(x.key)}</Link>)}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
