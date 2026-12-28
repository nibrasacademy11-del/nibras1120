import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { EnumSelect, ErrorBox, Field, Loading, Modal, Pill, useAction, useLoad } from '../components/ui.jsx';
import { Amounts, Money } from './Finance.jsx';
import { WhatsAppDialog } from './Crm360.jsx';
import { useAgo } from './WebOrders.jsx';

// «شغل النهارده» (24 Dec 2026): who to reach today and why, each customer once, with WhatsApp and
// "I called" beside the name. The server decides who is on the list (modules/crm/myDay.js).

const KINDS = ['receipt', 'waiting', 'overdue', 'followup', 'fresh', 'soon'];
const TONE = { receipt: 'ok', waiting: 'warn', overdue: 'warn', followup: 'info', fresh: 'gold', soon: 'muted' };
const OUTCOMES = ['reached', 'no_answer', 'busy', 'callback', 'interested', 'not_interested', 'wrong_number'];

function Reason({ r }) {
  const { t, fmtDate, fmtDay } = useI18n();
  const ago = useAgo();
  return (
    <li>
      <Pill tone={TONE[r.kind]}>{t(`md_${r.kind}`)}</Pill>
      <span>
        {r.kind === 'waiting' && <>{r.sent && r.sent !== 'message' ? `${t(`wo_k_${r.sent}`)} · ` : ''}{ago(r.at)}{r.text && (r.sent === 'message' ? <q>{r.text}</q> : <b className="md-row__what">{r.text}</b>)}</>}
        {r.kind === 'receipt' && ago(r.at)}
        {r.kind === 'overdue' && <><Amounts list={r.amounts} strong /> · {t('md_lateBy').replace('{n}', r.days)}</>}
        {r.kind === 'soon' && <><Amounts list={r.amounts} strong /> · {fmtDay(r.at)}</>}
        {r.kind === 'followup' && <>{r.title} · <span className={r.late ? 'late' : ''}>{fmtDate(r.at)}</span></>}
        {r.kind === 'fresh' && t('md_registered').replace('{when}', ago(r.at))}
      </span>
    </li>
  );
}

// A call made from the phone: what came of it, and when to call again
function CallDialog({ c, onClose, onDone }) {
  const { t } = useI18n();
  const [f, setF] = useState({ outcome: 'reached', summary: '', followUpAt: '' });
  const { busy, error, run } = useAction();
  const followups = c.reasons.filter((r) => r.kind === 'followup');
  const [close, setClose] = useState(true);
  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      await api(`/api/v2/customers/${c.id}/communications`, { method: 'POST', body: { channel: 'call', direction: 'outbound', outcome: f.outcome, summary: f.summary, followUpAt: f.followUpAt ? new Date(f.followUpAt).toISOString() : undefined } });
      if (close) for (const x of followups) await api(`/api/v2/tasks/${x.id}`, { method: 'PUT', body: { __v: x.__v, status: 'done', result: f.summary } });
      onDone();
    }).catch(() => {});
  };
  return (
    <Modal title={`${t('md_called')}: ${c.nameAr}`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <Field label={t('outcome')}><EnumSelect group="outcome" options={OUTCOMES} value={f.outcome} onChange={(v) => setF({ ...f, outcome: v })} /></Field>
        <Field label={`${t('summary')} (${t('optional')})`}><textarea rows={2} value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} /></Field>
        <Field label={`${t('scheduleFollowUp')} (${t('optional')})`}><input type="datetime-local" value={f.followUpAt} onChange={(e) => setF({ ...f, followUpAt: e.target.value })} /></Field>
        {followups.length > 0 && <label className="check"><input type="checkbox" checked={close} onChange={(e) => setClose(e.target.checked)} /> {t('md_closeFollowUp')}</label>}
        <ErrorBox error={error} />
        <div className="row"><button className="btn btn--primary" disabled={busy}>{t('save')}</button><button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button></div>
      </form>
    </Modal>
  );
}

function Person({ c, onDone }) {
  const { t, en } = useI18n();
  const [open, setOpen] = useState('');
  const { busy, error, run } = useAction();
  const done = (x) => run(() => api(`/api/v2/tasks/${x.id}`, { method: 'PUT', body: { __v: x.__v, status: 'done' } })).then(onDone).catch(() => {});
  // the list is read again once the person comes back from WhatsApp
  const closeWa = () => { setOpen(''); setTimeout(onDone, 600); };
  return (
    <li className={`md-row md-row--${c.reasons[0].kind}`}>
      <div className="md-row__who">
        {c.canOpen ? <Link to={`/customers/${c.id}`}><strong>{c.nameAr}</strong></Link> : <strong>{c.nameAr}</strong>}
        <small className="muted"><bdi dir="ltr">{c.customerNo}</bdi> · {en('status', c.status)}</small>
      </div>
      <ul className="md-row__why">{c.reasons.map((r, i) => <Reason key={i} r={r} />)}</ul>
      <div className="md-row__do">
        {c.canOpen && c.reasons.some((r) => r.kind === 'receipt') && <Link className="btn btn--primary btn--small" to={`/customers/${c.id}?tab=financial`}>{t('tr_open')}</Link>}
        {c.phone && <button type="button" className="btn btn--wa btn--small" onClick={() => setOpen('wa')}><i className="fab fa-whatsapp" aria-hidden="true" /> {t('fhWhatsapp')}</button>}
        {c.phone && <a className="btn btn--small btn--ghost md-row__tel" href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}>{t('md_call')}</a>}
        <button type="button" className="btn btn--small" onClick={() => setOpen('call')}>{t('md_called')}</button>
        {c.reasons.filter((r) => r.kind === 'followup').map((r) => <button key={r.id} type="button" className="btn btn--small btn--ghost" disabled={busy} title={r.title} onClick={() => done(r)}>{t('md_followDone')}</button>)}
      </div>
      <ErrorBox error={error} />
      {open === 'wa' && <WhatsAppDialog c={c} onClose={closeWa} />}
      {open === 'call' && <CallDialog c={c} onClose={() => setOpen('')} onDone={() => { setOpen(''); onDone(); }} />}
    </li>
  );
}

// How far a target is: the bar, what was reached and what is left
export function TargetBar({ label, done, goal, percent, money }) {
  const { t } = useI18n();
  if (!goal) return null;
  const show = (v) => (money ? <Money amount={v} currency={money} strong /> : <b>{v}</b>);
  const left = Math.max(0, Math.round((goal - done) * 100) / 100);
  return (
    <div className={`tg-bar${percent >= 100 ? ' is-done' : ''}`}>
      <div className="tg-bar__head"><span>{label}</span><strong dir="ltr">{percent}%</strong></div>
      <div className="tg-bar__track" role="progressbar" aria-label={label} aria-valuenow={Math.min(100, percent)} aria-valuemin="0" aria-valuemax="100"><span style={{ width: `${Math.min(100, percent)}%` }} /></div>
      <small>{show(done)} {t('tg_of')} {show(goal)}{left > 0 && <> · {t('tg_left')} {show(left)}</>}</small>
    </div>
  );
}
export const Bars = ({ x }) => {
  const { t } = useI18n();
  return (
    <div className="tg-bars">
      <TargetBar label={t('tg_collected')} done={x.collected} goal={x.amount} percent={x.amountPercent} money={x.currency} />
      <TargetBar label={t('tg_customers')} done={x.reachedCustomers} goal={x.customers} percent={x.customersPercent} />
    </div>
  );
};

function MyTarget({ target }) {
  const { t, label } = useI18n();
  if (!target.me && !target.teams.length && !target.members.length) return null;
  return (
    <section className="card">
      <h2>{t('tg_mine')}</h2>
      {target.me && <Bars x={target.me} />}
      {target.teams.map((x) => <div key={x.id}><h3>{label({ ar: x.name, en: x.nameEn })}</h3><Bars x={x} /></div>)}
      {target.members.length > 0 && <div className="tg-members">{target.members.map((m) => <div key={m.id}><strong>{m.name}</strong><Bars x={m} /></div>)}</div>}
    </section>
  );
}

export function LecturesToday({ items }) {
  const { t, label, lang } = useI18n();
  const hour = (v) => new Date(v).toLocaleTimeString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { hour: 'numeric', minute: '2-digit' });
  const now = Date.now();
  return (
    <section className="card">
      <h2>{t('md_lectures')} {items.length > 0 && <small className="muted">({items.length})</small>}</h2>
      {!items.length ? <p className="muted">{t('md_noLectures')}</p> : (
        <ul className="md-lectures">
          {items.map((l) => {
            const state = now > new Date(l.endsAt).getTime() ? 'ended' : now >= new Date(l.startsAt).getTime() ? 'live' : 'next';
            return (
              <li key={l.id} className={`is-${state}`}>
                <time>{hour(l.startsAt)}</time>
                <span><strong>{label({ ar: l.titleAr, en: l.titleEn })}</strong>{l.program && <small className="muted"><Link to={`/programs/${l.program.id}`}>{label(l.program)}</Link></small>}</span>
                {state === 'live' ? <Pill tone="ok">{t('md_live')}</Pill> : state === 'ended' ? <Pill tone="muted">{t('md_ended')}</Pill> : !l.hasLink && <Pill tone="warn">{t('md_noLink')}</Pill>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// `quiet`: nothing is shown when there is nobody to reach (the owner and the general manager
// seldom have customers of their own)
export default function MyDay({ quiet }) {
  const { t, fmtDate } = useI18n();
  const state = useLoad('/api/v2/my-day');
  const [kind, setKind] = useState('');
  const { busy, error, run } = useAction();
  return (
    <Loading state={state}>
      {(d) => {
        const count = (k) => d.items.filter((c) => c.reasons.some((r) => r.kind === k)).length;
        const shown = kind && count(kind) ? d.items.filter((c) => c.reasons.some((r) => r.kind === kind)) : d.items;
        const doneTask = (x) => run(() => api(`/api/v2/tasks/${x.id}`, { method: 'PUT', body: { __v: x.__v, status: 'done' } })).then(state.reload).catch(() => {});
        const list = (
          <section className="card">
            <div className="card-head"><h2>{t('md_title')}{d.items.length > 0 && <small className="muted"> ({d.items.length})</small>}</h2></div>
            {d.items.length > 0 && (
              <div className="chips">
                <button type="button" className={`chip${!kind || !count(kind) ? ' chip--on' : ''}`} onClick={() => setKind('')}>{t('all')} {d.items.length}</button>
                {KINDS.filter(count).map((k) => <button key={k} type="button" className={`chip${kind === k ? ' chip--on' : ''}`} onClick={() => setKind(kind === k ? '' : k)}>{t(`md_${k}`)} {count(k)}</button>)}
              </div>
            )}
            {!d.items.length ? <p className="md-clear">{t('md_clear')}</p> : <ul className="md-list">{shown.map((c) => <Person key={c.id} c={c} onDone={state.reload} />)}</ul>}
            {d.tasks.length > 0 && (
              <>
                <h3>{t('md_tasks')}</h3>
                <ErrorBox error={error} />
                <ul className="plain-list">{d.tasks.map((x) => <li key={x.id}><span>{x.title} <small className={x.late ? 'late' : 'muted'}>{fmtDate(x.at)}</small></span><button type="button" className="btn btn--small" disabled={busy} onClick={() => doneTask(x)}>{t('markDone')}</button></li>)}</ul>
              </>
            )}
          </section>
        );
        return (
          <>
            {d.desk && (
              <div className="attention">
                {[['/web-orders', 'oh_att_webOrders', d.desk.webOrders, 'hot'], ['/complaints?status=active', 'oh_att_complaints', d.desk.complaints, 'warm'], ['/requests', 'oh_att_requests', d.desk.dataRequests, 'warm']].map(([to, key, n, tone]) => <Link key={key} to={to} className={n ? `is-${tone}` : ''}><b>{n}</b>{t(key)}</Link>)}
              </div>
            )}
            <MyTarget target={d.target} />
            {(!quiet || d.items.length > 0 || d.tasks.length > 0) && list}
            {d.lectures && <LecturesToday items={d.lectures} />}
          </>
        );
      }}
    </Loading>
  );
}
