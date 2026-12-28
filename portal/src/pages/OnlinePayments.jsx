// Online payment in the CRM (28 Dec 2026): a payment link for a customer, and the list of what was paid
// online. Nothing here is recorded by hand: the system asks the gateway, then writes the payment down.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { ErrorBox, Field, Loading, Modal, Pager, Pill, useAction, useLoad } from '../components/ui.jsx';
import { sitePrice } from '../sitePrice.js';
import { CopyButton } from './Groups.jsx';
import { Money, ReasonPrompt } from './Finance.jsx';
import { useAgo } from './WebOrders.jsx';
import { waNumber } from '../components/PhoneActions.jsx';

const TONE = { open: 'gold', recording: 'info', paid: 'ok', review: 'warn', expired: 'muted', cancelled: 'muted' };

// The message goes to the customer, so the currency is written the way people say it
const CURRENCY = { SAR: 'ريال سعودي', EGP: 'جنيه مصري', AED: 'درهم إماراتي', USD: 'دولار أمريكي' };

// Copy it, or open WhatsApp with the message written
function ShareLink({ o, name, phone }) {
  const { t, lang } = useI18n();
  const text = t('op_message').replace('{name}', String(name || '').trim().split(/\s+/)[0] || '').replace('{what}', o.items.join('، ')).replace('{amount}', `${o.amount.toLocaleString('en-US')} ${(lang === 'ar' && CURRENCY[o.currency]) || o.currency}`).replace('{url}', o.url);
  const number = waNumber(phone);
  return (
    <div className="op-share">
      <input readOnly dir="ltr" value={o.url} aria-label={t('op_link')} onFocus={(e) => e.target.select()} />
      <div className="row">
        <CopyButton text={o.url} />
        {number.length >= 8 && <a className="btn btn--small btn--wa" href={`https://wa.me/${number}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">{t('op_whatsapp')}</a>}
      </div>
    </div>
  );
}

function PaymentLinkForm({ customer, charges, phone, onClose, onSaved }) {
  const { t, label } = useI18n();
  const owed = charges.filter((c) => c.status === 'active' && c.balance?.remaining > 0);
  const nextOf = (c) => { const i = (c?.installmentStatus || []).find((x) => x.remaining > 0); return c ? String(Math.min(i ? i.remaining : c.balance.remaining, c.balance.remaining)) : ''; };
  const [kind, setKind] = useState(owed.length ? 'charge' : 'program');
  const [f, setF] = useState({ charge: owed[0]?._id || '', amount: nextOf(owed[0]), program: '', price: '', discount: '', currency: 'SAR' });
  const programs = useLoad(kind === 'program' ? '/api/v2/programs?limit=500' : null);
  const { busy, error, run } = useAction();
  const [made, setMade] = useState(null);
  const charge = owed.find((c) => c._id === f.charge);
  const [site, setSite] = useState(null);
  const agreed = Math.round(((Number(f.price) || 0) - (Number(f.discount) || 0)) * 100) / 100;
  const pickProgram = (e) => {
    const p = (programs.data?.items || []).find((x) => x._id === e.target.value);
    const price = sitePrice(p);
    setSite(price.full > 0 ? price : null);
    setF({ ...f, program: e.target.value, price: price.full > 0 ? String(price.full) : '', discount: '', currency: price.currency });
  };
  const submit = (e) => {
    e.preventDefault();
    const body = kind === 'charge' ? { charge: f.charge, amount: Number(f.amount) } : { program: f.program, amount: agreed, currency: f.currency };
    run(() => api('/api/v2/payment-links', { method: 'POST', body: { customer: customer.id, ...body } })).then((r) => { setMade(r.item); onSaved(); }).catch(() => {});
  };
  if (made) {
    return (
      <Modal title={t('op_ready')} onClose={onClose}>
        <div className="stack">
          <p>{made.items.join('، ')}: <Money amount={made.amount} currency={made.currency} strong /></p>
          <ShareLink o={made} name={customer.nameAr} phone={phone} />
          <p className="muted">{t('op_readyHint')}</p>
          <div className="row"><button type="button" className="btn btn--primary" onClick={onClose}>{t('close')}</button></div>
        </div>
      </Modal>
    );
  }
  return (
    <Modal title={t('op_new')} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        {owed.length > 0 && (
          <div className="seg" role="group" aria-label={t('op_for')}>
            {['charge', 'program'].map((k) => <button key={k} type="button" className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>{t(k === 'charge' ? 'op_forCharge' : 'op_forProgram')}</button>)}
          </div>
        )}
        {kind === 'charge' ? (
          <>
            <Field label={t('charge')}>
              <select value={f.charge} onChange={(e) => setF({ ...f, charge: e.target.value, amount: nextOf(owed.find((c) => c._id === e.target.value)) })}>
                {owed.map((c) => <option key={c._id} value={c._id}>{c.description} ({c.balance.remaining} {c.currency})</option>)}
              </select>
            </Field>
            <Field label={`${t('amount')} (${charge?.currency || ''})`} hint={t('op_chargeHint')}><input type="number" step="0.01" min="0.01" max={charge?.balance.remaining} required dir="ltr" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          </>
        ) : (
          <>
            <Field label={t('op_program')}>
              <select required value={f.program} onChange={pickProgram}>
                <option value="">—</option>
                {(programs.data?.items || []).map((p) => <option key={p._id} value={p._id}>{label({ ar: p.titleAr, en: p.titleEn })}</option>)}
              </select>
            </Field>
            <Field label={`${t('amount')} (${f.currency})`} hint={site ? t('sitePriceHint') : undefined}>
              {site && site.pdf > 0
                ? <select value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })}><option value={String(site.full)}>{t('sitePaper')}: {site.full}</option><option value={String(site.pdf)}>{t('sitePdf')}: {site.pdf}</option></select>
                : <input type="number" step="0.01" min="0.01" required readOnly={!!site} dir="ltr" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />}
            </Field>
            <Field label={`${t('discount')} (${t('optional')})`}><input type="number" step="0.01" min="0" dir="ltr" value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} /></Field>
            <Field label={`${t('op_agreed')} (${f.currency})`} hint={t('op_programHint')}><input dir="ltr" disabled value={agreed || ''} /></Field>
          </>
        )}
        <ErrorBox error={error || programs.error} />
        <div className="row"><button className="btn btn--primary" disabled={busy}>{t('op_make')}</button><button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button></div>
      </form>
    </Modal>
  );
}

function Row({ o, one, phone, onChange, onResolve }) {
  const { t, fmtDate } = useI18n();
  const ago = useAgo();
  const { busy, error, run } = useAction();
  const act = (what) => run(() => api(`/api/v2/online-payments/${o.id}/${what}`, { method: 'POST' })).then(onChange).catch(() => {});
  const name = o.customer ? o.customer.name : o.payer?.name;
  return (
    <article className={`card wo-card${o.attention ? ' is-new' : ''}`}>
      <header className="wo-card__top">
        <Pill tone={TONE[o.status]}>{t(`op_s_${o.status}`)}</Pill>
        {o.test && <Pill tone="muted">{t('op_test')}</Pill>}
        <time dateTime={o.paidAt || o.at} title={fmtDate(o.paidAt || o.at)}>{ago(o.paidAt || o.at)}</time>
      </header>
      {!one && (
        <div className="wo-card__who">
          {o.customer ? <Link to={`/customers/${o.customer.id}?tab=financial`}><strong>{name}</strong></Link> : <strong>{name}</strong>}
          {o.customer && <small className="muted" dir="ltr">{o.customer.customerNo}</small>}
        </div>
      )}
      <ul className="wo-card__items"><li><span>{o.items.join('، ')}</span><b><Money amount={o.amount} currency={o.currency} /></b></li></ul>
      <p className="muted op-facts">
        {t(`op_from_${o.purpose}`)}{o.by ? ` · ${o.by}` : ''}{o.paidWith ? ` · ${o.paidWith}` : ''}{o.taken ? ` · ${t('op_taken')} ${o.taken.amount.toLocaleString('en-US')} ${o.taken.currency}` : ''}{o.fee > 0 ? ` · ${t('op_fee')} ${o.fee.toLocaleString('en-US')} ${o.feeCurrency}` : ''}
        {o.invoiceId && <> · {t('op_invoice')} <bdi dir="ltr">{o.invoiceId}</bdi></>}
      </p>
      {o.payments.length > 0 && <p className="op-facts">{o.payments.map((p) => <Link key={p.id} to={`/payments/${p.id}`}><bdi dir="ltr">{p.receiptNo}</bdi></Link>)}</p>}
      {o.attention && <p className="op-alert" role="status">{t(`op_a_${o.attention}`)}</p>}
      {o.resolvedAt && <p className="muted">{t('op_resolved')}: {o.resolution} <small>({o.resolvedBy})</small></p>}
      {o.status === 'open' && o.url && <ShareLink o={o} name={name} phone={phone || o.payer?.phone} />}
      <ErrorBox error={error} />
      <div className="row">
        {['open', 'expired', 'cancelled', 'recording'].includes(o.status) && <button type="button" className="btn btn--small" disabled={busy} onClick={() => act('check')}>{t('op_check')}</button>}
        {o.status === 'open' && <button type="button" className="btn btn--small btn--ghost" disabled={busy} onClick={() => act('cancel')}>{t('op_cancel')}</button>}
        {onResolve && o.attention && o.status !== 'recording' && <button type="button" className="btn btn--small btn--primary" onClick={() => onResolve(o)}>{t('op_resolve')}</button>}
      </div>
    </article>
  );
}

// In the customer's file: the button, and the links that are open or were just paid
export function CustomerPaymentLinks({ c, charges, onDone }) {
  const { t } = useI18n();
  const state = useLoad(`/api/v2/customers/${c.id}/payment-links`);
  const [open, setOpen] = useState(false);
  const d = state.data;
  if (!d || (!d.on && !d.items.length)) return null;
  const phone = c.contact?.phone || '';
  const again = () => { state.reload(); onDone(); };
  return (
    <section className="card">
      <div className="card-head">
        <h2>{t('op_title')}{d.test && <> <Pill tone="muted">{t('op_test')}</Pill></>}</h2>
        {d.on && <button type="button" className="btn btn--primary" onClick={() => setOpen(true)}>+ {t('op_new')}</button>}
      </div>
      {d.items.length ? <div className="wo-grid">{d.items.map((o) => <Row key={o.id} o={o} one phone={phone} onChange={again} />)}</div> : <p className="muted">{t('op_noneYet')}</p>}
      {open && <PaymentLinkForm customer={c} charges={charges} phone={phone} onClose={() => setOpen(false)} onSaved={state.reload} />}
    </section>
  );
}

// Finance → payments → online
export default function OnlinePayments({ initial = '' }) {
  const { t } = useI18n();
  const [f, setF] = useState({ state: ['attention', 'open', 'all'].includes(initial) ? initial : 'paid', page: 1 });
  const state = useLoad(`/api/v2/online-payments?state=${f.state}&page=${f.page}`, [f.state, f.page]);
  const [resolving, setResolving] = useState(null);
  return (
    <>
      <h1 className="page-title">{t('op_title')}</h1>
      <p className="muted">{t('op_hint')}</p>
      <div className="chips">
        {['paid', 'attention', 'open', 'all'].map((k) => <button key={k} type="button" className={`chip${f.state === k ? ' chip--on' : ''}`} aria-pressed={f.state === k} onClick={() => setF({ state: k, page: 1 })}>{t(k === 'all' ? 'all' : `op_f_${k}`)}{k === 'attention' && state.data?.attention > 0 ? ` (${state.data.attention})` : ''}</button>)}
      </div>
      <Loading state={state}>
        {(d) => (
          <>
            {!d.on && <p className="notice">{t('op_off')}</p>}
            {!d.items.length ? <section className="card"><p className="muted">{t(f.state === 'attention' ? 'op_noAttention' : 'noData')}</p></section>
              : <div className="wo-grid">{d.items.map((o) => <Row key={o.id} o={o} onChange={state.reload} onResolve={setResolving} />)}</div>}
            <Pager page={f.page} total={d.total} limit={d.limit} onPage={(page) => setF({ ...f, page })} />
          </>
        )}
      </Loading>
      {resolving && (
        <ReasonPrompt title={t('op_resolve')} label={t('op_whatDone')} onClose={() => setResolving(null)} onSubmit={(note) => api(`/api/v2/online-payments/${resolving.id}/resolve`, { method: 'POST', body: { note } }).then(state.reload)}>
          <p className="muted">{t(`op_a_${resolving.attention}`)}</p>
        </ReasonPrompt>
      )}
    </>
  );
}
