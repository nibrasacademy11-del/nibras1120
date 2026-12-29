// Online payment in the CRM (28 Dec 2026): a payment link for a customer, and the list of what was paid
// online. Nothing here is recorded by hand: the system asks the gateway, then writes the payment down.
// Links are made by team leaders and above (29 Dec 2026), in the customer's name, phone and email, and
// sent by the academy's own email. Until the gateway's keys are in place the form opens, and only the
// last button waits.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { ErrorBox, Field, Loading, Modal, Pager, Pill, useAction, useLoad } from '../components/ui.jsx';
import { sitePrice } from '../sitePrice.js';
import { CopyButton } from './Groups.jsx';
import { Money, ReasonPrompt } from './Finance.jsx';
import { useAgo } from './WebOrders.jsx';
import { CustomerPicker } from './Certificates.jsx';
import { waNumber } from '../components/PhoneActions.jsx';

const TONE = { open: 'gold', recording: 'info', paid: 'ok', review: 'warn', expired: 'muted', cancelled: 'muted' };

// The message goes to the customer, so the currency is written the way people say it
const CURRENCY = { SAR: 'ريال سعودي', EGP: 'جنيه مصري', AED: 'درهم إماراتي', USD: 'دولار أمريكي' };

// Copy it, or open WhatsApp with the message written
function ShareLink({ o, name, phone }) {
  const { t, lang } = useI18n();
  const text = t('op_message').replace('{name}', String(name || '').trim().split(/\s+/)[0] || '').replace('{what}', o.items.join('، ')).replace('{amount}', `${o.amount.toLocaleString('en-US')} ${(lang === 'ar' && CURRENCY[o.currency]) || o.currency}`).replace('{url}', o.link);
  const number = waNumber(phone);
  return (
    <div className="op-share">
      <input readOnly dir="ltr" value={o.link} aria-label={t('op_link')} onFocus={(e) => e.target.select()} />
      <div className="row">
        <CopyButton text={o.link} />
        {number.length >= 8 && <a className="btn btn--small btn--wa" href={`https://wa.me/${number}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">{t('op_whatsapp')}</a>}
      </div>
    </div>
  );
}

// d: what the server says a new link starts from (the customer's name, phone and email, and what they owe)
function PaymentLinkForm({ customer, d, onClose, onMade }) {
  const { t, label } = useI18n();
  const { owed } = d;
  const nextOf = (c) => (c ? String(c.next) : '');
  const [kind, setKind] = useState(owed.length ? 'charge' : 'program');
  const [f, setF] = useState({ charge: owed[0]?.id || '', amount: nextOf(owed[0]), program: '', price: '', discount: '', currency: 'SAR' });
  const [who, setWho] = useState({ name: d.payer.name || '', phone: d.payer.phone || '', email: d.payer.email || '' });
  const [send, setSend] = useState(true);
  const own = (k, more) => ({ value: who[k], onChange: (e) => setWho({ ...who, [k]: e.target.value }), ...more });
  const programs = useLoad(kind === 'program' ? '/api/v2/programs?limit=500' : null);
  const { busy, error, run } = useAction();
  const charge = owed.find((c) => c.id === f.charge);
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
    run(() => api('/api/v2/payment-links', { method: 'POST', body: { customer: customer.id, ...body, payer: who, email: send } })).then(onMade).catch(() => {});
  };
  return (
      <form className="stack" onSubmit={submit}>
        {!d.on && <div className="alert alert--warn" role="status">{t('op_waiting')}</div>}
        {owed.length > 0 && (
          <div className="seg" role="group" aria-label={t('op_for')}>
            {['charge', 'program'].map((k) => <button key={k} type="button" className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>{t(k === 'charge' ? 'op_forCharge' : 'op_forProgram')}</button>)}
          </div>
        )}
        {kind === 'charge' ? (
          <>
            <Field label={t('charge')}>
              <select value={f.charge} onChange={(e) => setF({ ...f, charge: e.target.value, amount: nextOf(owed.find((c) => c.id === e.target.value)) })}>
                {owed.map((c) => <option key={c.id} value={c.id}>{c.description} ({c.all.toLocaleString('en-US')} {c.currency})</option>)}
              </select>
            </Field>
            <Field label={`${t('amount')} (${charge?.currency || ''})`} hint={t('op_chargeHint')}><input type="number" step="0.01" min="0.01" max={charge?.all} required dir="ltr" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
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
        <fieldset className="op-who">
          <legend>{t('op_whose')}</legend>
          <div className="form-grid">
            <Field label={t('op_name')} wide><input required minLength={2} maxLength={120} {...own('name')} /></Field>
            <Field label={t('op_phone')}><input type="tel" dir="ltr" maxLength={40} {...own('phone')} /></Field>
            <Field label={t('op_email')}><input type="email" dir="ltr" maxLength={160} required={send} {...own('email')} /></Field>
          </div>
          <small className="muted">{t('op_whoseHint')}</small>
        </fieldset>
        <label className="check"><input type="checkbox" checked={send} onChange={(e) => setSend(e.target.checked)} /> {t('op_send')}</label>
        <ErrorBox error={error || programs.error} />
        <div className="row"><button className="btn btn--primary" disabled={busy || !d.on}>{t(send ? 'op_makeSend' : 'op_make')}</button><button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button></div>
      </form>
  );
}

// The link is made: where it went, and copying or sharing it
function Made({ item: o, emailed, onClose }) {
  const { t, fmtDay } = useI18n();
  return (
    <div className="stack">
      {emailed === true && <div className="alert alert--ok" role="status">{t('op_sentTo')} <bdi dir="ltr">{o.emailed.to}</bdi></div>}
      {emailed === false && <div className="alert alert--warn" role="alert">{t('op_notSent')}</div>}
      <p>{o.items.join('، ')}: <Money amount={o.amount} currency={o.currency} strong /></p>
      <ShareLink o={o} name={o.payer.name} phone={o.payer.phone} />
      <p className="muted">{t('op_readyHint').replace('{day}', fmtDay(o.dueAt))}</p>
      <div className="row"><button type="button" className="btn btn--primary" onClick={onClose}>{t('close')}</button></div>
    </div>
  );
}

// customer: { id, name }
export function PaymentLinkDialog({ customer, onClose, onSaved }) {
  const { t } = useI18n();
  const state = useLoad(`/api/v2/customers/${customer.id}/payment-links`);
  const [made, setMade] = useState(null);
  return (
    <Modal title={made ? t('op_ready') : `${t('op_new')}: ${customer.name}`} onClose={onClose}>
      {made ? <Made {...made} onClose={onClose} /> : (
        <Loading state={state}>
          {(d) => (d.canMake ? <PaymentLinkForm customer={customer} d={d} onClose={onClose} onMade={(r) => { setMade(r); onSaved(r.item); }} /> : <p className="muted">{t('forbidden')}</p>)}
        </Loading>
      )}
    </Modal>
  );
}

// From the list of links: whose it is first
function NewLink({ onSaved }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [c, setC] = useState(null);
  const close = () => { setOpen(false); setC(null); };
  return (
    <>
      <button type="button" className="btn btn--primary" onClick={() => setOpen(true)}>+ {t('op_new')}</button>
      {open && !c && <Modal title={t('op_pick')} onClose={close}><CustomerPicker value={null} onPick={(x) => x && setC({ id: x.id, name: x.nameAr || x.name })} /></Modal>}
      {open && c && <PaymentLinkDialog customer={c} onClose={close} onSaved={onSaved} />}
    </>
  );
}

// The email with the link once more, to the same address or another one
function EmailAgain({ o, onClose, onDone }) {
  const { t } = useI18n();
  const [email, setEmail] = useState(o.emailed?.to || o.payer?.email || '');
  const { busy, error, run } = useAction();
  const submit = (e) => {
    e.preventDefault();
    run(() => api(`/api/v2/online-payments/${o.id}/email`, { method: 'POST', body: { email } })).then(onDone).catch(() => {});
  };
  return (
    <Modal title={t('op_sendEmail')} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <Field label={t('op_email')}><input type="email" dir="ltr" required maxLength={160} value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <ErrorBox error={error} />
        <div className="row"><button className="btn btn--primary" disabled={busy}>{t('op_sendDo')}</button><button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button></div>
      </form>
    </Modal>
  );
}

function Row({ o, one, canMake, onChange, onResolve }) {
  const { t, fmtDate } = useI18n();
  const ago = useAgo();
  const { busy, error, run } = useAction();
  const [emailing, setEmailing] = useState(false);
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
      {o.emailed && <p className="muted op-facts"><span>{t('op_sentTo')} <bdi dir="ltr">{o.emailed.to}</bdi> · {ago(o.emailed.at)}{o.emailed.times > 1 ? ` · ${t('op_times').replace('{n}', o.emailed.times)}` : ''}</span></p>}
      {o.status === 'open' && o.link && <ShareLink o={o} name={o.payer?.name || name} phone={o.payer?.phone} />}
      <ErrorBox error={error} />
      <div className="row">
        {canMake && o.status === 'open' && <button type="button" className="btn btn--small" onClick={() => setEmailing(true)}>{t(o.emailed ? 'op_sendAgain' : 'op_sendEmail')}</button>}
        {['open', 'expired', 'cancelled', 'recording'].includes(o.status) && <button type="button" className="btn btn--small" disabled={busy} onClick={() => act('check')}>{t('op_check')}</button>}
        {canMake && o.status === 'open' && <button type="button" className="btn btn--small btn--ghost" disabled={busy} onClick={() => act('cancel')}>{t('op_cancel')}</button>}
        {onResolve && o.attention && o.status !== 'recording' && <button type="button" className="btn btn--small btn--primary" onClick={() => onResolve(o)}>{t('op_resolve')}</button>}
      </div>
      {emailing && <EmailAgain o={o} onClose={() => setEmailing(false)} onDone={() => { setEmailing(false); onChange(); }} />}
    </article>
  );
}

// In the customer's file: the button, and the links that are open or were just paid
export function CustomerPaymentLinks({ c, onDone }) {
  const { t } = useI18n();
  const state = useLoad(`/api/v2/customers/${c.id}/payment-links`);
  const [open, setOpen] = useState(false);
  const d = state.data;
  if (!d || (!d.canMake && !d.items.length)) return null;
  const again = () => { state.reload(); onDone(); };
  return (
    <section className="card">
      <div className="card-head">
        <h2>{t('op_links')}{d.test && <> <Pill tone="muted">{t('op_test')}</Pill></>}</h2>
        {d.canMake && <button type="button" className="btn btn--primary" onClick={() => setOpen(true)}>+ {t('op_new')}</button>}
      </div>
      {d.items.length ? <div className="wo-grid">{d.items.map((o) => <Row key={o.id} o={o} one canMake={d.canMake} onChange={again} />)}</div> : <p className="muted">{t(d.on ? 'op_noneYet' : 'op_waiting')}</p>}
      {open && <PaymentLinkDialog customer={{ id: c.id, name: c.nameAr }} onClose={() => setOpen(false)} onSaved={state.reload} />}
    </section>
  );
}

// Finance → payments → online, and the page of links a team leader has (own): the same list, of the
// customers they work with
export default function OnlinePayments({ initial = '', own = false }) {
  const { t } = useI18n();
  const [f, setF] = useState({ state: ['attention', 'open', 'all'].includes(initial) ? initial : own ? 'open' : 'paid', page: 1 });
  const state = useLoad(`/api/v2/online-payments?state=${f.state}&page=${f.page}`, [f.state, f.page]);
  const [resolving, setResolving] = useState(null);
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{t(own ? 'op_links' : 'op_title')}</h1>
          <p className="muted">{t(own ? 'op_linksHint' : 'op_hint')}</p>
        </div>
        {state.data?.canMake && <NewLink onSaved={() => (f.state === 'open' && f.page === 1 ? state.reload() : setF({ state: 'open', page: 1 }))} />}
      </div>
      <div className="chips">
        {(own ? ['open', 'paid', 'all'] : ['paid', 'attention', 'open', 'all']).map((k) => <button key={k} type="button" className={`chip${f.state === k ? ' chip--on' : ''}`} aria-pressed={f.state === k} onClick={() => setF({ state: k, page: 1 })}>{t(k === 'all' ? 'all' : `op_f_${k}`)}{k === 'attention' && state.data?.attention > 0 ? ` (${state.data.attention})` : ''}</button>)}
      </div>
      <Loading state={state}>
        {(d) => (
          <>
            {!d.on && <p className="notice">{t('op_waiting')}</p>}
            {!d.items.length ? <section className="card"><p className="muted">{t(f.state === 'attention' ? 'op_noAttention' : 'noData')}</p></section>
              : <div className="wo-grid">{d.items.map((o) => <Row key={o.id} o={o} canMake={d.canMake} onChange={state.reload} onResolve={own ? undefined : setResolving} />)}</div>}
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
