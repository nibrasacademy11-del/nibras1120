// Pictures of bank transfers that customers send from the website (24 Dec 2026). A receipt is not a
// payment: open it, check the money arrived, then record the payment from here or say why not.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { Loading, Pager, Pill, useLoad } from '../components/ui.jsx';
import PhoneActions from '../components/PhoneActions.jsx';
import { PaymentForm, ReasonPrompt } from './Finance.jsx';
import { useAgo } from './WebOrders.jsx';

const TONE = { waiting: 'gold', recorded: 'ok', rejected: 'warn' };
const fileOf = (r) => `/api/v2/transfer-receipts/${r.id}/file`;

function Card({ r, one, onOpen }) {
  const { t, fmtDate } = useI18n();
  const ago = useAgo();
  const c = r.customer;
  return (
    <article className={`card tr-card${r.status === 'waiting' ? ' is-new' : ''}`}>
      <a className="tr-card__pic" href={fileOf(r)} target="_blank" rel="noreferrer" aria-label={t('tr_open')}>
        {r.isPdf ? <span>PDF</span> : <img src={fileOf(r)} alt="" loading="lazy" />}
      </a>
      <div className="tr-card__body">
        <header className="wo-card__top"><Pill tone={TONE[r.status]}>{t(`tr_s_${r.status}`)}</Pill><time dateTime={r.at} title={fmtDate(r.at)}>{ago(r.at)}</time></header>
        {!one && <div className="wo-card__who">{c ? <Link to={`/customers/${c.id}?tab=financial`}><strong>{c.nameAr}</strong></Link> : <strong>{r.name}</strong>}{c && <small className="muted" dir="ltr">{c.customerNo}</small>}</div>}
        {!one && <div className="wo-card__contact"><PhoneActions phone={r.phone} />{c?.owner && <span className="muted">{c.owner}</span>}</div>}
        {r.about && <p>{r.about}</p>}
        {r.amount && <p>{t('tr_wrote')}: <strong><bdi>{r.amount}</bdi></strong></p>}
        {r.status === 'recorded' && r.payment && <p><Link to={`/payments/${r.payment.id}`}><bdi dir="ltr">{r.payment.receiptNo}</bdi></Link> <small className="muted">{r.decidedBy}</small></p>}
        {r.status === 'rejected' && <p className="muted">{r.reason} <small>({r.decidedBy})</small></p>}
        {r.status === 'waiting' && (
          <div className="row">
            {c ? <button type="button" className="btn btn--primary btn--small" onClick={() => onOpen('pay', r)}>{t('recordPayment')}</button> : <small className="muted">{t('tr_noFile')}</small>}
            <button type="button" className="btn btn--ghost btn--small" onClick={() => onOpen('no', r)}>{t('tr_reject')}</button>
          </div>
        )}
      </div>
    </article>
  );
}

function Dialogs({ open, customer, onClose, onDone }) {
  const { t } = useI18n();
  if (!open) return null;
  const r = open.r;
  if (open.kind === 'no') return (
    <ReasonPrompt title={t('tr_reject')} label={t('tr_why')} onClose={onClose} onSubmit={(reason) => api(`/api/v2/transfer-receipts/${r.id}/reject`, { method: 'POST', body: { reason } }).then(onDone)} />
  );
  return <PaymentForm receipt={r} customer={customer || { id: r.customer.id, nameAr: r.customer.nameAr }} onClose={onClose} onSaved={onDone} />;
}

// In the customer's file: only what is still waiting
export function CustomerReceipts({ c, onDone }) {
  const { t } = useI18n();
  const state = useLoad(`/api/v2/transfer-receipts?customer=${c.id}`);
  const [open, setOpen] = useState(null);
  const items = state.data?.items || [];
  if (!items.length) return null;
  return (
    <section className="card">
      <h2>{t('tr_title')} <small className="muted">({items.length})</small></h2>
      <div className="tr-grid">{items.map((r) => <Card key={r.id} r={r} one onOpen={(kind, x) => setOpen({ kind, r: x })} />)}</div>
      <Dialogs open={open} customer={c} onClose={() => setOpen(null)} onDone={() => { setOpen(null); state.reload(); onDone(); }} />
    </section>
  );
}

export default function Receipts() {
  const { t } = useI18n();
  const [f, setF] = useState({ state: 'waiting', page: 1 });
  const state = useLoad(`/api/v2/transfer-receipts?state=${f.state}&page=${f.page}`, [f.state, f.page]);
  const [open, setOpen] = useState(null);
  return (
    <>
      <h1 className="page-title">{t('tr_title')}</h1>
      <p className="muted">{t('tr_hint')}</p>
      <div className="chips">{['waiting', 'recorded', 'rejected'].map((k) => <button key={k} type="button" className={`chip${f.state === k ? ' chip--on' : ''}`} onClick={() => setF({ state: k, page: 1 })}>{t(`tr_s_${k}`)}{k === 'waiting' && state.data ? ` ${state.data.waiting}` : ''}</button>)}</div>
      <Loading state={state}>
        {(d) => (
          <>
            {!d.items.length ? <section className="card"><p className="muted">{t(f.state === 'waiting' ? 'tr_none' : 'noData')}</p></section>
              : <div className="tr-grid">{d.items.map((r) => <Card key={r.id} r={r} onOpen={(kind, x) => setOpen({ kind, r: x })} />)}</div>}
            <Pager page={f.page} total={d.total} limit={d.limit} onPage={(page) => setF({ ...f, page })} />
          </>
        )}
      </Loading>
      <Dialogs open={open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); state.reload(); }} />
    </>
  );
}
