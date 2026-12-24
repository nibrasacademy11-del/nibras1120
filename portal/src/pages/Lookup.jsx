import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, pickMessage } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useI18n } from '../i18n.jsx';
import { useTyped } from '../components/ui.jsx';
import { SmartSearch } from './Customers.jsx';

// Search any customer. The owner, the assistant and team leaders get the flexible search (a part
// of the name or number, close spellings, results while typing). Everyone else looks a customer
// up by the full number, mobile, email, national ID or passport (nobody browses other people's
// customers); it searches by itself once something complete is typed, no Enter needed.
// People who are not responsible for the customer see the basic card and can ask for more.
export default function Lookup() {
  const { me } = useAuth();
  const searchesAll = ['super_admin', 'assistant', 'team_manager', 'team_leader', 'customer_service'].includes(me?.user?.role);
  return searchesAll ? <><SmartSearch /></> : <ExactLookup />;
}

function ExactLookup() {
  const { t, lang } = useI18n();
  const [q, setQ] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const search = async (text) => {
    if (text.length < 4) { setResult(null); setError(''); return; }
    setBusy(true);
    setError('');
    try {
      setResult((await api(`/api/v2/customers/lookup?q=${encodeURIComponent(text)}`)).items);
    } catch (err) {
      setError(pickMessage(err.message, lang));
      setResult(null);
    } finally {
      setBusy(false);
    }
  };
  useTyped(q, search, 450);

  return (
    <>
      <h1 className="page-title">{t('lookup')}</h1>
      <form className="card lookup-form" onSubmit={(e) => { e.preventDefault(); search(q.trim()); }}>
        <p className="muted">{t('lookupHint')}</p>
        <div className="row">
          <input type="search" dir="ltr" autoComplete="off" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="NB-000123" className="grow" />
          {busy && <small className="muted">…</small>}
        </div>
        {error && <div className="alert alert--error">{error}</div>}
      </form>
      {result && (
        <section className="card">
          {!result.length ? <p className="muted">{t('noResults')}</p> : (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>{t('customerNo')}</th><th>{t('name')}</th><th>{t('owner')}</th><th /></tr></thead>
                <tbody>
                  {result.map((c) => (
                    <tr key={c.id}>
                      <td dir="ltr">{c.customerNo}</td>
                      <td>{c.name}</td>
                      <td>{c.owner ? c.owner.name : t('unassigned')}</td>
                      <td><Link to={`/customers/${c.id}`}>{c.access === 'full' ? t('open_file') : c.canRequestAccess ? t('requestAccess') : t('open_file')}</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  );
}
