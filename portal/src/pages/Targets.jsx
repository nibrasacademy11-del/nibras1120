import { useState } from 'react';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { ErrorBox, Loading, useAction, useLoad } from '../components/ui.jsx';
import { Amounts } from './Finance.jsx';
import { TargetBar } from './MyDay.jsx';

// The monthly targets (24 Dec 2026): the owner and the general manager write the number, the rest is
// counted from the payments and the registrations.

const CURRENCIES = ['SAR', 'EGP', 'USD', 'AED'];
const shift = (m, n) => { const [y, k] = m.split('-').map(Number); return new Date(Date.UTC(y, k - 1 + n, 1)).toISOString().slice(0, 7); };

function Row({ x, kind, month, open }) {
  const { t, label } = useI18n();
  const [now, setNow] = useState(x);
  const start = { amount: x.amount || '', currency: x.currency, customers: x.customers || '' };
  const [f, setF] = useState(start);
  const [saved, setSaved] = useState(start);
  const { busy, error, run } = useAction();
  const changed = String(f.amount) !== String(saved.amount) || f.currency !== saved.currency || String(f.customers) !== String(saved.customers);
  const save = (e) => {
    e.preventDefault();
    run(async () => { const r = await api('/api/v2/targets', { method: 'PUT', body: { month, [kind]: x.id, ...f } }); setNow({ ...r.item, name: x.name }); setSaved(f); }).catch(() => {});
  };
  return (
    <li className="tg-row">
      <div className="tg-row__who">
        <strong>{label({ ar: x.name, en: x.nameEn })}</strong>
        <small className="muted">{t('tg_soFar')}: <Amounts list={[...(now.collected ? [{ currency: now.currency, amount: now.collected }] : []), ...now.others]} /> · {now.reachedCustomers} {t('tg_customersWord')}</small>
      </div>
      <div className="tg-bars">
        <TargetBar label={t('tg_collected')} done={now.collected} goal={now.amount} percent={now.amountPercent} money={now.currency} />
        <TargetBar label={t('tg_customers')} done={now.reachedCustomers} goal={now.customers} percent={now.customersPercent} />
        {!now.amount && !now.customers && <p className="muted">{t('tg_none')}</p>}
      </div>
      {open && (
        <form className="tg-row__set" onSubmit={save}>
          <label>{t('tg_amount')}<span className="tg-row__money"><input type="number" min="0" step="any" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /><select aria-label={t('currency')} dir="ltr" value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>{[...new Set([...CURRENCIES, x.currency])].map((c) => <option key={c}>{c}</option>)}</select></span></label>
          <label>{t('tg_customers')}<input type="number" min="0" step="1" inputMode="numeric" value={f.customers} onChange={(e) => setF({ ...f, customers: e.target.value })} /></label>
          <button className={`btn btn--small${changed ? ' btn--primary' : ''}`} disabled={busy || !changed}>{t('save')}</button>
          <ErrorBox error={error} />
        </form>
      )}
    </li>
  );
}

export default function Targets() {
  const { t } = useI18n();
  const [month, setMonth] = useState('');
  const state = useLoad(`/api/v2/targets${month ? `?month=${month}` : ''}`, [month]);
  const { busy, error, run } = useAction();
  const [note, setNote] = useState('');
  const copy = (m) => run(async () => { const r = await api('/api/v2/targets/copy', { method: 'POST', body: { month: m } }); setNote(r.copied ? t('tg_copied').replace('{n}', r.copied) : t('tg_copiedNone')); state.reload(); }).catch(() => {});
  return (
    <>
      <h1 className="page-title">{t('tg_title')}</h1>
      <Loading state={state}>
        {(d) => {
          const open = d.month >= d.thisMonth;
          return (
            <>
              <section className="card">
                <div className="card-head">
                  <p className="muted">{open ? t('tg_hint') : t('tg_over')}</p>
                  <div className="row">
                    <button type="button" className="btn btn--small btn--ghost" onClick={() => { setNote(''); setMonth(shift(d.month, -1)); }}>{t('tg_prev')}</button>
                    <input type="month" aria-label={t('pr_month')} value={d.month} onChange={(e) => { if (e.target.value) { setNote(''); setMonth(e.target.value); } }} />
                    <button type="button" className="btn btn--small btn--ghost" onClick={() => { setNote(''); setMonth(shift(d.month, 1)); }}>{t('tg_next')}</button>
                    {open && <button type="button" className="btn btn--small" disabled={busy} onClick={() => copy(d.month)}>{t('tg_copy')}</button>}
                  </div>
                </div>
                {note && <div className="alert alert--info">{note}</div>}
                <ErrorBox error={error} />
              </section>
              {d.teams.length > 0 && <section className="card"><h2>{t('teams')}</h2><ul className="tg-list">{d.teams.map((x) => <Row key={`${d.month}:${x.id}:${x.amount}:${x.customers}`} x={x} kind="team" month={d.month} open={open} />)}</ul></section>}
              <section className="card"><h2>{t('employees')}</h2>{!d.people.length ? <p className="muted">{t('noData')}</p> : <ul className="tg-list">{d.people.map((x) => <Row key={`${d.month}:${x.id}:${x.amount}:${x.customers}`} x={x} kind="user" month={d.month} open={open} />)}</ul>}</section>
            </>
          );
        }}
      </Loading>
    </>
  );
}
