// Payment statements («إفادة مالية») and price quotes («عرض سعر»), 8 Dec 2026. Issued by customer
// service, the general manager and the owner; printed in the academy's design with a QR code that
// opens the public check page. A quote carries the customer's name and phone only.
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, pickMessage } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useI18n } from '../i18n.jsx';
import { BrandBand, PrintFooter } from '../components/Print.jsx';
import { ErrorBox, Field, Loading, Modal, Pill, useLoad } from '../components/ui.jsx';
import { QrImg } from './Finance.jsx';

const fmtMoney = (amount, currency) => `${Number(amount || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${currency}`;
const totalsText = (list) => (list && list.length ? list.map((x) => fmtMoney(x.amount, x.currency)).join(' + ') : '0');
const TYPE_AR = { course: 'دورة', diploma: 'دبلوم', master: 'ماجستير', phd: 'دكتوراه' };
const TYPE_EN = { course: 'Course', diploma: 'Diploma', master: "Master's", phd: 'PhD' };

// ---- issuing ----

function StatementDialog({ c, onClose }) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [addressedTo, setAddressedTo] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const issue = async () => {
    setBusy(true); setError('');
    try {
      const r = await api('/api/v2/issued-documents', { method: 'POST', body: { kind: 'statement', customer: c.id, addressedTo, note } });
      navigate(`/issued-documents/${r.item._id}`);
    } catch (e) { setError(pickMessage(e.message, lang)); setBusy(false); }
  };
  return (
    <Modal title={`${t('doc_statement')}: ${c.nameAr}`} onClose={onClose}>
      <div className="stack">
        <p className="muted"><small>{t('doc_statementHint')}</small></p>
        <Field label={t('doc_addressedTo')} hint={t('doc_addressedToHint')}><input value={addressedTo} maxLength={200} placeholder="إلى من يهمه الأمر" onChange={(e) => setAddressedTo(e.target.value)} /></Field>
        <Field label={t('doc_note')}><textarea rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <ErrorBox error={error} />
        <div className="row"><button type="button" className="btn btn--primary" disabled={busy} onClick={issue}>{t('doc_issue')}</button><button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button></div>
      </div>
    </Modal>
  );
}

export function QuoteDialog({ c, onClose }) {
  const { t, lang, label } = useI18n();
  const navigate = useNavigate();
  const programs = useLoad('/api/v2/programs?limit=500');
  const [name, setName] = useState(c?.nameAr || '');
  const [phone, setPhone] = useState(c?.contact?.phone || c?.contact?.whatsapp || '');
  const [picked, setPicked] = useState([]);
  const [pdf, setPdf] = useState([]);   // courses quoted with the PDF certificate only
  const [filter, setFilter] = useState('');
  const [discount, setDiscount] = useState('0');
  const [days, setDays] = useState('14');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const issue = async () => {
    setBusy(true); setError('');
    try {
      const r = await api('/api/v2/issued-documents', { method: 'POST', body: { kind: 'quote', customer: c?.id, name, phone, programs: picked, pdf: pdf.filter((x) => picked.includes(x)), discountPercent: Number(discount) || 0, validDays: Number(days) || 14, note } });
      navigate(`/issued-documents/${r.item._id}`);
    } catch (e) { setError(pickMessage(e.message, lang)); setBusy(false); }
  };
  return (
    <Modal title={t('doc_quote')} onClose={onClose} wide>
      <div className="stack">
        <p className="muted"><small>{t('doc_quoteHint')}</small></p>
        <div className="form-grid">
          <Field label={t('doc_name')}><input value={name} maxLength={160} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label={t('phone')}><input dir="ltr" value={phone} maxLength={40} onChange={(e) => setPhone(e.target.value)} /></Field>
        </div>
        <Field label={t('doc_programs')}>
          <input type="search" placeholder={t('doc_findProgram')} value={filter} onChange={(e) => setFilter(e.target.value)} />
        </Field>
        <Loading state={programs}>
          {(d) => (
            <div className="doc-picker">
              {d.items.filter((p) => !filter || `${p.titleAr} ${p.titleEn}`.toLowerCase().includes(filter.toLowerCase())).map((p) => (
                <label key={p._id} className={`doc-pick${picked.includes(p._id) ? ' on' : ''}`}>
                  <input type="checkbox" checked={picked.includes(p._id)} onChange={() => toggle(p._id)} />
                  <span>{label({ ar: p.titleAr, en: p.titleEn })} <small className="muted">· {lang === 'en' ? TYPE_EN[p.type] : TYPE_AR[p.type]}</small></span>
                  {p.pdfPrice > 0 && picked.includes(p._id) && (
                    <select value={pdf.includes(p._id) ? 'pdf' : 'full'} aria-label={t('wsPdfPrice')} onChange={(e) => setPdf((l) => (e.target.value === 'pdf' ? [...l, p._id] : l.filter((x) => x !== p._id)))}>
                      <option value="full">{t('doc_certDelivery')}</option><option value="pdf">{t('doc_certPdf')}</option>
                    </select>
                  )}
                  <b dir="ltr">{fmtMoney(pdf.includes(p._id) ? p.pdfPrice : p.price, p.currency)}</b>
                </label>
              ))}
            </div>
          )}
        </Loading>
        <div className="form-grid">
          <Field label={t('doc_discount')}><input type="number" min="0" max="100" dir="ltr" value={discount} onChange={(e) => setDiscount(e.target.value)} /></Field>
          <Field label={t('doc_validDays')}><input type="number" min="1" max="90" dir="ltr" value={days} onChange={(e) => setDays(e.target.value)} /></Field>
        </div>
        <Field label={t('doc_note')}><textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <ErrorBox error={error} />
        <div className="row"><button type="button" className="btn btn--primary" disabled={busy || !picked.length} onClick={issue}>{t('doc_issue')} ({picked.length})</button><button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button></div>
      </div>
    </Modal>
  );
}

// The two buttons on a customer file
export function DocumentButtons({ c }) {
  const { t } = useI18n();
  const { can } = useAuth();
  const [open, setOpen] = useState('');
  if (!can('documents.create', 'all')) return null;
  return (
    <>
      {c.permissions?.sections?.financial && <button type="button" className="btn btn--ghost" onClick={() => setOpen('statement')}>{t('doc_statement')}</button>}
      <button type="button" className="btn btn--ghost" onClick={() => setOpen('quote')}>{t('doc_quote')}</button>
      {open === 'statement' && <StatementDialog c={c} onClose={() => setOpen('')} />}
      {open === 'quote' && <QuoteDialog c={c} onClose={() => setOpen('')} />}
    </>
  );
}

// ---- the list ----

export function IssuedDocsList() {
  const { t, fmtDay } = useI18n();
  const { can } = useAuth();
  const navigate = useNavigate();
  const [kind, setKind] = useState('');
  const [q, setQ] = useState('');
  const [newQuote, setNewQuote] = useState(false);
  const path = useMemo(() => `/api/v2/issued-documents?limit=100${kind ? `&kind=${kind}` : ''}${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`, [kind, q]);
  const state = useLoad(path);
  return (
    <>
      <div className="page-head">
        <h1 className="page-title">{t('doc_title')}</h1>
        {can('documents.create', 'all') && <button type="button" className="btn btn--primary" onClick={() => setNewQuote(true)}>+ {t('doc_newQuote')}</button>}
      </div>
      <p className="muted">{t('doc_listHint')}</p>
      <div className="tabs">
        {[['', 'doc_all'], ['statement', 'doc_statements'], ['quote', 'doc_quotes']].map(([k, key]) => <button key={k} type="button" className={`tab${kind === k ? ' active' : ''}`} onClick={() => setKind(k)}>{t(key)}</button>)}
      </div>
      <section className="card">
        <Field label={t('doc_search')}><input type="search" value={q} placeholder="ST-000001 / QT-000001" onChange={(e) => setQ(e.target.value)} /></Field>
        <Loading state={state}>
          {(d) => (d.items.length === 0 ? <p className="empty">{t('doc_none')}</p> : (
            <div className="table-wrap"><table className="table">
              <thead><tr><th>{t('doc_no')}</th><th>{t('doc_kind')}</th><th>{t('doc_name')}</th><th>{t('doc_total')}</th><th>{t('date')}</th><th>{t('doc_by')}</th><th>{t('status')}</th></tr></thead>
              <tbody>
                {d.items.map((x) => (
                  <tr key={x._id} onClick={() => navigate(`/issued-documents/${x._id}`)}>
                    <td dir="ltr" className="nowrap"><Link to={`/issued-documents/${x._id}`}>{x.no}</Link></td>
                    <td>{x.kind === 'statement' ? t('doc_statement') : t('doc_quote')}</td>
                    <td>{x.name}{x.customerNo && <small className="muted" dir="ltr"> · {x.customerNo}</small>}</td>
                    <td dir="ltr">{totalsText(x.totals)}</td>
                    <td>{fmtDay(x.createdAt)}</td>
                    <td>{x.issuedByName}</td>
                    <td>{x.status === 'cancelled' ? <Pill tone="muted">{t('doc_cancelled')}</Pill> : <Pill tone="ok">{t('doc_valid')}</Pill>}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          ))}
        </Loading>
      </section>
      {newQuote && <QuoteDialog onClose={() => setNewQuote(false)} />}
    </>
  );
}

// ---- the printable document ----

function DocSheet({ d, verifyUrl }) {
  const { t, fmtDay } = useI18n();
  const isQuote = d.kind === 'quote';
  return (
    <section className="card receipt doc-sheet">
      <BrandBand title={isQuote ? `${t('doc_quote')} · Price Quotation` : `${t('doc_statement')} · Payment Statement`}>
        <div className="receipt-no">
          <span dir="ltr">{d.no}</span>
          {d.status === 'cancelled' ? <Pill tone="muted">{t('doc_cancelled')}</Pill> : <Pill tone="ok">{t('doc_valid')}</Pill>}
        </div>
      </BrandBand>
      <div className="receipt-body">
        <table className="table receipt-table">
          <tbody>
            <tr><th>{t('date')}</th><td>{fmtDay(d.createdAt)}</td><th>{isQuote ? t('doc_validUntil') : t('doc_customerNo')}</th><td dir="ltr">{isQuote ? fmtDay(d.validUntil) : d.customerNo}</td></tr>
            <tr><th>{t('doc_name')}</th><td colSpan={isQuote ? 1 : 3}><strong>{d.name}</strong>{!isQuote && d.nameEn && <small className="muted" dir="ltr"> · {d.nameEn}</small>}</td>{isQuote && <><th>{t('phone')}</th><td dir="ltr">{d.phone}</td></>}</tr>
          </tbody>
        </table>

        {isQuote ? (
          <>
            <p className="receipt-line">{t('doc_quoteIntro')}</p>
            <table className="table doc-items">
              <thead><tr><th>#</th><th>{t('doc_program')}</th><th>{t('doc_type')}</th><th>{t('doc_price')}</th></tr></thead>
              <tbody>
                {d.items.map((i, n) => (
                  <tr key={n}><td>{n + 1}</td><td>{i.titleAr}{i.titleEn && <small className="muted" dir="ltr"><br />{i.titleEn}</small>}</td><td>{TYPE_AR[i.type] || i.type}</td><td dir="ltr" className="nowrap">{fmtMoney(i.price, i.currency)}</td></tr>
                ))}
                {d.discountPercent > 0 && <tr><td colSpan={3}>{t('doc_discount')}</td><td dir="ltr">{d.discountPercent}%</td></tr>}
                <tr className="receipt-total"><th colSpan={3}>{t('doc_total')}</th><td dir="ltr"><strong>{totalsText(d.totals)}</strong></td></tr>
              </tbody>
            </table>
          </>
        ) : (
          <>
            <p className="receipt-line">{t('doc_to')}: <strong>{d.addressedTo}</strong></p>
            <p className="receipt-line">{t('doc_statementIntro').replace('{name}', d.name)}</p>
            {d.programs.length > 0 && <p className="receipt-line">{t('doc_enrolledIn')}: {d.programs.join('، ')}</p>}
            <table className="table doc-items">
              <thead><tr><th>{t('receiptNo')}</th><th>{t('paidAt')}</th><th>{t('forWhat')}</th><th>{t('amount')}</th></tr></thead>
              <tbody>
                {d.payments.map((p) => (
                  <tr key={p.receiptNo}><td dir="ltr" className="nowrap">{p.receiptNo}</td><td>{fmtDay(p.paidAt)}</td><td>{p.forWhat || '—'}</td><td dir="ltr" className="nowrap">{fmtMoney(p.amount - (p.refunded || 0), p.currency)}{p.refunded > 0 && <small className="muted"> ({t('refunds')} {fmtMoney(p.refunded, p.currency)})</small>}</td></tr>
                ))}
                <tr className="receipt-total"><th colSpan={3}>{t('doc_paidTotal')}</th><td dir="ltr"><strong>{totalsText(d.totals)}</strong></td></tr>
                <tr><th colSpan={3}>{t('doc_remaining')}</th><td dir="ltr"><strong>{totalsText(d.remaining)}</strong></td></tr>
              </tbody>
            </table>
            <p className="muted"><small>{t('doc_statementFoot')}</small></p>
          </>
        )}
        {d.note && <p className="receipt-line">{t('doc_note')}: {d.note}</p>}
        {d.status === 'cancelled' && <div className="alert alert--error">{t('doc_cancelled')}: {d.cancelReason}</div>}
        <div className="receipt-bottom">
          <div className="receipt-sign"><span>{t('doc_issuedBy')}: {d.issuedByName}</span><span>{t('signStamp')}</span></div>
          <div className="receipt-qr"><QrImg text={verifyUrl} /><small>{t('doc_scan')}</small></div>
        </div>
      </div>
      <PrintFooter />
    </section>
  );
}

export function IssuedDocPage() {
  const { id } = useParams();
  const { t, lang } = useI18n();
  const { can } = useAuth();
  const state = useLoad(`/api/v2/issued-documents/${id}`, [id]);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const cancel = async () => {
    setError('');
    try { await api(`/api/v2/issued-documents/${id}/cancel`, { method: 'POST', body: { reason } }); setCancelling(false); state.reload(); } catch (e) { setError(pickMessage(e.message, lang)); }
  };
  return (
    <Loading state={state}>
      {({ item, verifyUrl }) => (
        <>
          <div className="page-head no-print">
            <Link to="/issued-documents" className="muted">← {t('doc_title')}</Link>
            <div className="row">
              <button type="button" className="btn btn--primary" onClick={() => window.print()}>{t('doc_print')}</button>
              {item.customer && <Link className="btn btn--ghost" to={`/customers/${item.customer}`}>{t('doc_openFile')}</Link>}
              {item.status === 'valid' && can('documents.archive', 'all') && <button type="button" className="btn btn--ghost" onClick={() => setCancelling(true)}>{t('doc_cancel')}</button>}
            </div>
          </div>
          <DocSheet d={item} verifyUrl={verifyUrl} />
          {cancelling && (
            <Modal title={`${t('doc_cancel')}: ${item.no}`} onClose={() => setCancelling(false)}>
              <div className="stack">
                <p className="muted"><small>{t('doc_cancelHint')}</small></p>
                <Field label={t('reason')}><textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
                <ErrorBox error={error} />
                <div className="row"><button type="button" className="btn btn--danger" disabled={!reason.trim()} onClick={cancel}>{t('doc_cancel')}</button><button type="button" className="btn btn--ghost" onClick={() => setCancelling(false)}>{t('cancel')}</button></div>
              </div>
            </Modal>
          )}
        </>
      )}
    </Loading>
  );
}
