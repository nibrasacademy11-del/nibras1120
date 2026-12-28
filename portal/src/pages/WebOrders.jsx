// What customers send from the website (23 Dec 2026): the registration form, orders and messages.
// The owner, the general manager and customer service. A request leaves the list by itself once
// someone contacts the customer (WhatsApp, a call or an email from their file).
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useI18n } from '../i18n.jsx';
import { ErrorBox, Loading, Pager, Pill, StaffSelect, useAction, useLoad, useTyped } from '../components/ui.jsx';
import PhoneActions from '../components/PhoneActions.jsx';
import { WhatsAppDialog } from './Crm360.jsx';
import { Money } from './Finance.jsx';

const STATUSES = ['New', 'In Progress', 'Replied', 'Closed'];
const TONE = { New: 'warn', 'In Progress': 'gold', Replied: 'ok', Closed: 'muted' };
const KIND_TONE = { application: 'gold', order: 'ok', message: 'info' };
const statusKey = (s) => `inq_${s.replace(' ', '')}`;

// "3 hours ago" in the reader's language
export function useAgo() {
  const { lang } = useI18n();
  return (v) => {
    const s = (new Date(v).getTime() - Date.now()) / 1000;
    const f = new Intl.RelativeTimeFormat(lang === 'en' ? 'en' : 'ar-u-nu-latn', { numeric: 'auto' });
    for (const [unit, size] of [['day', 86400], ['hour', 3600], ['minute', 60]]) if (Math.abs(s) >= size) return f.format(Math.round(s / size), unit);
    return f.format(0, 'minute');
  };
}

function Order({ o, canAssign, onChange }) {
  const { t, fmtDate } = useI18n();
  const ago = useAgo();
  const [wa, setWa] = useState(false);
  const [more, setMore] = useState(false);
  const { busy, error, run } = useAction();
  const c = o.customer;
  const setStatus = (status) => run(() => api(`/api/v2/web-orders/${o.id}`, { method: 'PUT', body: { status } })).then(onChange).catch(() => {});
  const assign = (to) => to && run(() => api('/api/v2/customers/assign', { method: 'POST', body: { customerIds: [c.id], to, reason: t('wo_assignReason') } })).then(onChange).catch(() => {});
  const text = String(o.message || '');
  const long = text.length > 220;
  return (
    <article className={`card wo-card wo-card--${o.kind}${o.status === 'New' ? ' is-new' : ''}`}>
      <header className="wo-card__top">
        <Pill tone={KIND_TONE[o.kind]}>{t(`wo_k_${o.kind}`)}</Pill>
        {o.paidOnline && <Pill tone="ok">{t('wo_paid')} {o.paidOnline.amount.toLocaleString('en-US')} {o.paidOnline.currency}</Pill>}
        {o.paymentMethod && o.kind === 'order' && <Pill tone="muted">{t(`wo_pay_${o.paymentMethod}`)}</Pill>}
        {o.ad && <Pill tone="info">{t('wo_ad')}: {o.ad.name}</Pill>}
        <time dateTime={o.at} title={fmtDate(o.at)}>{ago(o.at)}</time>
      </header>
      <div className="wo-card__who">
        {c ? <Link to={`/customers/${c.id}`}><strong>{c.name}</strong></Link> : <strong>{o.name}</strong>}
        {c && <small className="muted" dir="ltr">{c.customerNo}</small>}
      </div>
      <div className="wo-card__contact">
        <PhoneActions phone={o.phone} />
        {o.email && <a dir="ltr" href={`mailto:${o.email}`}>{o.email}</a>}
        {o.country && <span className="muted">{o.country}</span>}
      </div>
      {o.items.length > 0 && (
        <ul className="wo-card__items">
          {o.items.map((i, n) => <li key={n}><span>{i.title}</span><b><Money amount={i.amount} currency={i.currency} /></b></li>)}
        </ul>
      )}
      {o.application && (
        <dl className="wo-card__facts">
          {[['wo_program', o.program], ['nationality', o.application.nationality], ['job', o.application.job], ['address', o.application.address]].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{t(k)}</dt><dd>{v}</dd></div>)}
        </dl>
      )}
      {o.kind === 'message' && text && (
        <p className="wo-card__text">{long && !more ? `${text.slice(0, 220)}…` : text}{long && <> <button type="button" className="link" onClick={() => setMore(!more)}>{t(more ? 'wo_less' : 'wo_more')}</button></>}</p>
      )}
      <ErrorBox error={error} />
      <footer className="wo-card__foot">
        {c && <button type="button" className="btn btn--wa" onClick={() => setWa(true)}>{t('wo_reply')}</button>}
        {c && canAssign && (
          <label className="wo-card__pick"><small>{t('wo_with')}</small><StaffSelect value={c.owner?.id || ''} onChange={assign} /></label>
        )}
        {c && !canAssign && <span className="wo-card__pick"><small>{t('wo_with')}</small><strong>{c.owner ? c.owner.name : t('unassigned')}</strong></span>}
        <label className="wo-card__pick"><small>{t('status')}</small>
          <select value={o.status} disabled={busy} onChange={(e) => setStatus(e.target.value)}>{STATUSES.map((s) => <option key={s} value={s}>{t(statusKey(s))}</option>)}</select>
        </label>
        {o.handledBy && o.status !== 'New' && <small className="muted wo-card__by"><Pill tone={TONE[o.status]}>{t(statusKey(o.status))}</Pill> {o.handledBy}{o.handledAt ? ` · ${ago(o.handledAt)}` : ''}</small>}
      </footer>
      {wa && <WhatsAppDialog c={{ id: c.id, nameAr: c.name }} onClose={() => { setWa(false); onChange(); }} />}
    </article>
  );
}

export default function WebOrders() {
  const { t } = useI18n();
  const { can } = useAuth();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const set = (changes) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) { if (v) next.set(k, v); else next.delete(k); }
    if (!('page' in changes)) next.delete('page');
    setParams(next);
  };
  useTyped(q, (v) => { if (v !== (params.get('q') || '')) set({ q: v }); });
  const view = params.get('state') || 'open';
  const kind = params.get('kind') || '';
  const state = useLoad(`/api/v2/web-orders?${params}`);
  const chip = (on, label, click) => <button type="button" className={`chip${on ? ' chip--on' : ''}`} aria-pressed={on} onClick={click}>{label}</button>;
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t('wo_title')}</h1>
          <p className="muted" style={{ margin: 0 }}>{t('wo_intro')}</p>
        </div>
      </div>
      <section className="card wo-filters no-print">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('wo_search')} aria-label={t('search')} />
        <div className="chips">
          {chip(view === 'open', t('wo_open'), () => set({ state: '' }))}
          {chip(view === 'Replied', t('inq_Replied'), () => set({ state: 'Replied' }))}
          {chip(view === 'all', t('all'), () => set({ state: 'all' }))}
          <span className="chips__gap" />
          {['application', 'order', 'message'].map((k) => <span key={k}>{chip(kind === k, t(`wo_k_${k}`), () => set({ kind: kind === k ? '' : k }))}</span>)}
          <span className="chips__gap" />
          {chip(params.get('unassigned') === '1', t('wo_noOwner'), () => set({ unassigned: params.get('unassigned') ? '' : '1' }))}
        </div>
      </section>
      <Loading state={state}>
        {(d) => (!d.items.length ? <section className="card empty"><p>{t(view === 'open' ? 'wo_none' : 'noResults')}</p></section> : (
          <>
            <div className="wo-grid">{d.items.map((o) => <Order key={o.id} o={o} canAssign={can('customers.manage', 'all')} onChange={state.reload} />)}</div>
            <p className="muted">{t('total')}: {d.total}</p>
            <Pager page={d.page} total={d.total} limit={d.limit} onPage={(p) => set({ page: String(p) })} />
          </>
        ))}
      </Loading>
    </>
  );
}
