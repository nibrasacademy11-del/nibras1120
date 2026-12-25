// The advertisements (23 Dec 2026): a link for each one, what came through it, and what a customer
// cost. Whoever opens the link and registers, orders or writes within 30 days is counted for it.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { EnumSelect, ErrorBox, Field, Loading, Modal, Pill, useAction, useLoad } from '../components/ui.jsx';
import { Amounts, Money } from './Finance.jsx';

const CURRENCIES = ['SAR', 'EGP', 'USD', 'AED'];

function Copy({ url }) {
  const { t } = useI18n();
  const [ok, setOk] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(url); setOk(true); setTimeout(() => setOk(false), 1800); } catch { setOk(false); } };
  return <div className="ref-link"><code dir="ltr">{url}</code><button type="button" className="btn btn--primary btn--small" onClick={copy}>{t(ok ? 'ca_copied' : 'ca_copy')}</button></div>;
}

// Where the link opens: the pages an advertisement usually leads to, one program, or an employee's form
function TargetPick({ value, onChange }) {
  const { t, label } = useI18n();
  const programs = useLoad('/api/courses?limit=500');
  const PAGES = [['/', 'ad_pHome'], ['/pages/ar/programs.html', 'ad_pPrograms'], ['/pages/ar/application.html', 'ad_pForm'], ['/pages/ar/contact.html', 'ad_pContact']];
  const list = (programs.data?.courses || []).map((c) => ({ path: `/programs/${encodeURIComponent(c.slug)}`, name: label({ ar: c.titleAr, en: c.titleEn }) }));
  const known = PAGES.some(([p]) => p === value) || list.some((c) => c.path === value);
  const [other, setOther] = useState(Boolean(value) && !known && value !== '/');
  return (
    <>
      <select value={other || (!known && !programs.loading) ? '*' : value} onChange={(e) => { if (e.target.value === '*') setOther(true); else { setOther(false); onChange(e.target.value); } }}>
        {PAGES.map(([p, k]) => <option key={p} value={p}>{t(k)}</option>)}
        <optgroup label={t('ad_pOne')}>{list.map((c) => <option key={c.path} value={c.path}>{c.name}</option>)}</optgroup>
        <option value="*">{t('ad_pOther')}</option>
      </select>
      {other && <input dir="ltr" value={value} onChange={(e) => onChange(e.target.value.trim())} placeholder="https://www.nibras-ac.com/r/…/form" />}
    </>
  );
}

function AdForm({ ad, platforms, onClose, onDone }) {
  const { t } = useI18n();
  const [f, setF] = useState({ name: ad?.name || '', platform: ad?.platform || 'facebook', target: ad?.target || '/' });
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    run(() => api(ad ? `/api/v2/ads/${ad.id}` : '/api/v2/ads', { method: ad ? 'PUT' : 'POST', body: { name: f.name, platform: f.platform, target: f.target } })).then(onDone).catch(() => {});
  };
  return (
    <Modal title={t(ad ? 'ad_edit' : 'ad_new')} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <Field label={`${t('ad_name')} *`} hint={t('ad_nameHint')}><input required maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t('ad_platform')}><EnumSelect group="adPlatform" options={platforms} value={f.platform} onChange={(v) => setF({ ...f, platform: v })} /></Field>
        <Field label={t('ad_target')}><TargetPick value={f.target} onChange={(v) => setF({ ...f, target: v })} /></Field>
        <ErrorBox error={error} />
        <div className="row"><button className="btn btn--primary" disabled={busy}>{t('save')}</button><button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button></div>
      </form>
    </Modal>
  );
}

function Spend({ ad, onClose, onDone }) {
  const { t, fmtDay } = useI18n();
  const [f, setF] = useState({ amount: '', currency: ad.spend[0]?.currency || 'SAR', date: '', note: '' });
  const { busy, error, run } = useAction();
  const add = (e) => {
    e.preventDefault();
    run(() => api(`/api/v2/ads/${ad.id}/spend`, { method: 'POST', body: { amount: Number(f.amount), currency: f.currency, date: f.date || undefined, note: f.note } })).then(() => { setF({ ...f, amount: '', note: '' }); onDone(); }).catch(() => {});
  };
  const remove = (id) => window.confirm(t('ad_spendRemove')) && run(() => api(`/api/v2/ads/${ad.id}/spend/${id}`, { method: 'DELETE' })).then(onDone).catch(() => {});
  return (
    <Modal title={`${t('ad_spend')}: ${ad.name}`} onClose={onClose}>
      <form className="form-grid" onSubmit={add}>
        <Field label={`${t('amount')} *`}><input type="number" min="0.01" step="0.01" dir="ltr" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label={t('currency')}><select dir="ltr" value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label={t('date')}><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label={t('ad_note')}><input maxLength={200} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        <div className="field--wide"><ErrorBox error={error} /></div>
        <div className="row field--wide"><button className="btn btn--primary" disabled={busy}>{t('ad_spendAdd')}</button></div>
      </form>
      {ad.entries.length > 0 && (
        <ul className="plain-list ad-spend">
          {ad.entries.map((s) => <li key={s.id}><strong><Money amount={s.amount} currency={s.currency} /></strong> <small className="muted">{fmtDay(s.date)}{s.note ? ` · ${s.note}` : ''}</small> <button type="button" className="link" onClick={() => remove(s.id)}>{t('ad_remove')}</button></li>)}
        </ul>
      )}
    </Modal>
  );
}

const Figures = ({ a }) => {
  const { t } = useI18n();
  return (
    <div className="ad-figs">
      {a.visits !== undefined && <div><b>{a.visits}</b><small>{t('ad_visits')}</small></div>}
      <div><b>{a.requests}</b><small>{t('ad_requests')}</small></div>
      <div><b>{a.customers}</b><small>{t('ad_customers')}</small></div>
      <div><b>{a.paying}</b><small>{t('ad_paying')}</small></div>
      <div className="ad-figs__money"><b><Amounts list={a.collected} empty="0" /></b><small>{t('ad_collected')}</small></div>
    </div>
  );
};

export default function Ads() {
  const { t, en } = useI18n();
  const state = useLoad('/api/v2/ads');
  const [form, setForm] = useState(null);
  const [spend, setSpend] = useState(null);
  const { error, run } = useAction();
  const toggle = (a) => run(() => api(`/api/v2/ads/${a.id}`, { method: 'PUT', body: { active: !a.active } })).then(state.reload).catch(() => {});
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('ad_title')}</h1>
          <p className="muted" style={{ margin: 0 }}>{t('ad_intro')}</p>
        </div>
        <button type="button" className="btn btn--primary" onClick={() => setForm({})}>+ {t('ad_new')}</button>
      </div>
      <ErrorBox error={error} />
      <Loading state={state}>
        {(d) => (
          <>
            {!d.items.length && !d.tagged.length && <section className="card empty"><p>{t('ad_none')}</p></section>}
            <div className="ad-grid">
              {d.items.map((a) => (
                <article key={a.id} className={`card ad-card${a.active ? '' : ' is-off'}`}>
                  <header><h2>{a.name}</h2><Pill tone="info">{en('adPlatform', a.platform)}</Pill>{!a.active && <Pill tone="muted">{t('ad_off')}</Pill>}</header>
                  <Copy url={a.url} />
                  <Figures a={a} />
                  <div className="ad-cost">
                    <span>{t('ad_spend')}: <strong><Amounts list={a.spend} empty="0" /></strong></span>
                    {a.perCustomer && <span>{t('ad_perCustomer')}: <strong><Money amount={a.perCustomer.amount} currency={a.perCustomer.currency} /></strong></span>}
                    {a.perPaying && <span>{t('ad_perPaying')}: <strong><Money amount={a.perPaying.amount} currency={a.perPaying.currency} /></strong></span>}
                  </div>
                  <footer className="row">
                    <button type="button" className="btn btn--small" onClick={() => setSpend(a.id)}>{t('ad_spendAdd')}</button>
                    {a.customers > 0 && <Link className="btn btn--small btn--ghost" to={`/customers?ad=${a.id}`}>{t('ad_show')}</Link>}
                    <button type="button" className="btn btn--small btn--ghost" onClick={() => setForm(a)}>{t('edit')}</button>
                    <button type="button" className="btn btn--small btn--ghost" onClick={() => toggle(a)}>{t(a.active ? 'ad_stop' : 'ad_start')}</button>
                  </footer>
                </article>
              ))}
              {d.tagged.map((a) => (
                <article key={`u-${a.name}`} className="card ad-card">
                  <header><h2>{a.name}</h2><Pill tone="info">{en('adPlatform', a.platform)}</Pill></header>
                  <p className="muted"><small>{t('ad_tagged')}</small></p>
                  <Figures a={a} />
                </article>
              ))}
            </div>
            {form && <AdForm ad={form.id ? form : null} platforms={d.platforms} onClose={() => setForm(null)} onDone={() => { setForm(null); state.reload(); }} />}
            {spend && d.items.some((a) => a.id === spend) && <Spend ad={d.items.find((a) => a.id === spend)} onClose={() => setSpend(null)} onDone={state.reload} />}
          </>
        )}
      </Loading>
    </>
  );
}
