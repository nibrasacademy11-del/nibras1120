// "My link" (1 Dec 2026): every staff member's personal sign-up link. Customers who sign up or send
// a request through it within 30 days become theirs, and they get a notification.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n.jsx';
import { Loading, Pill, useLoad } from './ui.jsx';

function CopyLink({ url }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { setCopied(false); }
  };
  return (
    <div className="ref-link">
      <code dir="ltr">{url}</code>
      <button type="button" className="btn btn--primary btn--small" onClick={copy}>{copied ? t('ca_copied') : t('ca_copy')}</button>
    </div>
  );
}

export default function ReferralCard({ compact = false }) {
  const { t, fmtDay } = useI18n();
  const state = useLoad('/api/v2/me/referral');
  return (
    <section className="card">
      <h2>{t('ref_title')}</h2>
      <Loading state={state}>
        {(d) => (
          <>
            <p className="muted"><small>{t('ref_hint')}</small></p>
            <strong>{t('ref_form')}</strong>
            <p className="muted"><small>{t('ref_formHint')}</small></p>
            <CopyLink url={d.formUrl} />
            <small className="muted">{t('ref_site')}</small>
            <CopyLink url={d.url} />
            <small className="muted">{t('ref_register')}</small>
            <CopyLink url={d.registerUrl} />
            <div className="info-grid" style={{ marginTop: 10 }}>
              <div className="info"><small>{t('ref_total')}</small><div><strong>{d.total}</strong></div></div>
              <div className="info"><small>{t('ref_month')}</small><div><strong>{d.month}</strong></div></div>
            </div>
            {!compact && (
              <>
                <h3 style={{ marginTop: 14 }}>{t('ref_recent')}</h3>
                {!d.recent.length ? <p className="empty">{t('ref_none')}</p> : (
                  <ul className="plain-list">
                    {d.recent.map((c) => (
                      <li key={c._id}>
                        {c.stillMine ? <Link to={`/customers/${c._id}`}>{c.nameAr}</Link> : c.nameAr}
                        {' '}<small className="muted" dir="ltr">{c.customerNo}</small>
                        {' '}<small className="muted">· {fmtDay(c.createdAt)}</small>
                        {!c.stillMine && <> <Pill tone="muted">{t('ref_moved')}</Pill></>}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </>
        )}
      </Loading>
    </section>
  );
}
