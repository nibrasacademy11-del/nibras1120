// Bundles of hand-written certificates (21 Nov 2026), in "Issue by hand":
//   person: one person, several certificates (5 diplomas, a master, a transcript...)
//   people: the same certificate for several people (customers of the academy or not)
// Issued all together (all or none) under one bundle number, then downloaded as one PDF with every
// certificate or a ZIP with one PDF each, chosen before downloading. The bundle opens again later.
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { ErrorBox, Field, Loading, Modal, useAction, useLoad } from '../components/ui.jsx';
import { CertificateSheet, CustomerPicker } from './Certificates.jsx';
import { exportCertificates } from '../certExport.js';
import { rulesOk } from '../rules.js';

let seq = 0;
const uid = () => `k${(seq += 1)}`;
const today = () => new Date().toISOString().slice(0, 10);
const year = String(new Date().getFullYear());
const blankRows = () => [{ module: '', percentage: '', grade: '' }, { module: '', percentage: '', grade: '' }, { module: '', percentage: '', grade: '' }];
const blankCert = (docType = 'diploma') => ({ id: uid(), docType, program: '', programEn: '', hours: '', specialization: '', degree: '', admittedYear: year, conferredYear: year, rows: blankRows() });
// what the server takes for one certificate's own fields
const certBody = (c) => ({ docType: c.docType, program: c.program, programEn: c.programEn, hours: Number(c.hours) || 0, ...(c.docType === 'degree' ? { specialization: c.specialization, degree: c.degree, admittedYear: c.admittedYear, conferredYear: c.conferredYear, rows: c.rows.filter((r) => r.module) } : {}) });

// The fields of one certificate (its kind, program, hours, or a transcript's details and rows)
function CertFields({ value: c, onChange, types }) {
  const { t, lang } = useI18n();
  const set = (k) => (e) => onChange({ ...c, [k]: e.target.value });
  const setRow = (i, k) => (e) => onChange({ ...c, rows: c.rows.map((r, j) => (j === i ? { ...r, [k]: e.target.value } : r)) });
  return (
    <div className="form-grid">
      <Field label={t('certDocType')}>
        <select value={c.docType} onChange={set('docType')}>
          {types.map((x) => <option key={x.key} value={x.key} disabled={!x.ready}>{lang === 'en' ? x.en : x.ar}</option>)}
        </select>
      </Field>
      <Field label={`${t('program')} (AR)`}><input required value={c.program} onChange={set('program')} /></Field>
      <Field label={`${t('program')} (EN)`}><input required dir="ltr" value={c.programEn} onChange={set('programEn')} /></Field>
      {c.docType !== 'degree' && <Field label={t('trainingHours')}><input type="number" min="0" max="5000" value={c.hours} onChange={set('hours')} /></Field>}
      {c.docType === 'degree' && (
        <>
          <Field label={t('trSpecialization')}><input required dir="ltr" value={c.specialization} onChange={set('specialization')} placeholder="Business Administration" /></Field>
          <Field label={t('trDegree')}><input required dir="ltr" value={c.degree} onChange={set('degree')} placeholder="Master" /></Field>
          <Field label={t('trAdmitted')}><input dir="ltr" inputMode="numeric" pattern="[0-9]{4}" value={c.admittedYear} onChange={set('admittedYear')} /></Field>
          <Field label={t('trConferred')}><input dir="ltr" inputMode="numeric" pattern="[0-9]{4}" value={c.conferredYear} onChange={set('conferredYear')} /></Field>
          <div className="field--wide tr-rows-box">
            <table className="table tr-rows" dir="ltr">
              <thead><tr><th>Module Name</th><th>Percentage</th><th>Grade</th><th /></tr></thead>
              <tbody>
                {c.rows.map((r, i) => (
                  <tr key={i}>
                    <td><input value={r.module} onChange={setRow(i, 'module')} /></td>
                    <td><input type="number" min="0" max="100" step="0.1" value={r.percentage} onChange={setRow(i, 'percentage')} /></td>
                    <td><input value={r.grade} onChange={setRow(i, 'grade')} maxLength={4} placeholder={window.NibrasCertificate?.gradeOf(r.percentage) || t('trGradeAuto')} /></td>
                    <td><button type="button" className="btn btn--ghost btn--sm" disabled={c.rows.length < 2} onClick={() => onChange({ ...c, rows: c.rows.filter((x, j) => j !== i) })}>✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="row"><button type="button" className="btn btn--ghost btn--sm" disabled={c.rows.length >= 15} onClick={() => onChange({ ...c, rows: [...c.rows, { module: '', percentage: '', grade: '' }] })}>+ {t('trAddRow')}</button></div>
          </div>
        </>
      )}
    </div>
  );
}

// Choosing how the bundle is downloaded, then downloading it
export function BundleDownload({ certs, name }) {
  const { t } = useI18n();
  const [format, setFormat] = useState('pdf');
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const go = async () => {
    setError('');
    setProgress([0, certs.length]);
    try {
      await exportCertificates(certs, { format, name, onProgress: (d, n) => setProgress([d, n]) });
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setProgress(null);
    }
  };
  return (
    <div className="bundle-download">
      <strong>{t('bd_how')}</strong>
      <label className="choice"><input type="radio" name="bd-format" checked={format === 'pdf'} onChange={() => setFormat('pdf')} /> <span><b>{t('bd_onePdf')}</b><small className="muted">{t('bd_onePdfHint').replace('{n}', certs.length)}</small></span></label>
      <label className="choice"><input type="radio" name="bd-format" checked={format === 'zip'} onChange={() => setFormat('zip')} /> <span><b>{t('bd_zip')}</b><small className="muted">{t('bd_zipHint')}</small></span></label>
      <div className="row">
        <button type="button" className="btn btn--primary" disabled={!!progress || !certs.length} onClick={go}>{progress ? t('bd_making').replace('{d}', progress[0]).replace('{n}', progress[1]) : t('bd_download')}</button>
      </div>
      {error && <div className="alert alert--error">{error}</div>}
    </div>
  );
}

// The certificates of a bundle as small pictures; one opens large
function Thumbs({ certs }) {
  const [open, setOpen] = useState(null);
  return (
    <>
      <div className="bundle-thumbs">
        {certs.map((c, i) => (
          <button type="button" key={c._id || i} className="bundle-thumb" onClick={() => setOpen(c)}>
            <CertificateSheet cert={c} design={c.design} verifyUrl={window.NibrasCertificate ? window.NibrasCertificate.verifyUrl(c.cert_num) : ''} />
            <small dir="ltr">{c.cert_num}</small>
          </button>
        ))}
      </div>
      {open && <Modal title={open.cert_num} onClose={() => setOpen(null)} wide><CertificateSheet cert={open} design={open.design} verifyUrl={window.NibrasCertificate ? window.NibrasCertificate.verifyUrl(open.cert_num) : ''} /></Modal>}
    </>
  );
}

// What a bundle looks like before it is issued: the same design the server will freeze
function previewOf(form, n, i, numbering) {
  const no = numbering.mode === 'manual' && numbering.start ? numberAt(numbering.start, i) : `NC-…${i + 1}`;
  const subjectAr = form.program || 'اسم البرنامج';
  const subjectEn = form.programEn || 'Program name';
  return {
    _id: `p${i}`,
    cert_num: no,
    trainee_name: n.name || 'اسم المتدرب',
    nameEn: n.nameEn || 'Trainee name',
    hours: Number(form.hours) || 0,
    issue_date: form.date || today(),
    status: 'Valid',
    design: { layout: 'nibras', docType: form.docType, gender: n.gender || 'male', subjectAr, subjectEn, ...(form.docType === 'degree' ? { transcript: { specialization: form.specialization || 'Specialization', degree: form.degree || 'Degree', programEn: subjectEn, admittedYear: form.admittedYear, conferredYear: form.conferredYear, rows: form.rows.filter((r) => r.module) } } : {}) }
  };
}
function numberAt(start, i) {
  const m = /^(.*?)(\d+)$/.exec(String(start).trim().toUpperCase());
  if (!m) return String(start).toUpperCase();
  return `${m[1]}${String(Number(m[2]) + i).padStart(m[2].length, '0')}`;
}

// ---- issuing a bundle ----
export function BundleIssue({ mode }) {
  const { t, lang } = useI18n();
  const typesState = useLoad('/api/v2/certificates/manual/types', []);
  const types = typesState.data?.items || [];
  const [date, setDate] = useState(today());
  const [numbering, setNumbering] = useState({ mode: 'auto', start: '' });
  // person: one person, many certificates
  const [person, setPerson] = useState({ name: '', nameEn: '', gender: '', linked: false, customer: null });
  const [items, setItems] = useState([blankCert('diploma')]);
  const [quick, setQuick] = useState({ docType: 'diploma', count: 3 });
  // people: one certificate, many people
  const [item, setItem] = useState(blankCert('course'));
  const [people, setPeople] = useState([]);
  const [picking, setPicking] = useState(false);
  const [done, setDone] = useState(null);
  const { busy, error, run } = useAction();

  const setPersonField = (k) => (e) => setPerson({ ...person, [k]: e.target.value });
  const pickPerson = (c) => setPerson((p) => ({ ...p, customer: c, name: p.name || (c && c.nameAr) || '', nameEn: p.nameEn || (c && c.nameEn) || '' }));
  const updateItem = (id, v) => setItems(items.map((x) => (x.id === id ? v : x)));
  const addPerson = (c) => setPeople([...people, { id: uid(), customer: c || null, name: c ? c.nameAr || '' : '', nameEn: c ? c.nameEn || '' : '', gender: '' }]);
  const setPersonRow = (id, k) => (e) => setPeople(people.map((p) => (p.id === id ? { ...p, [k]: e.target.value } : p)));

  const count = mode === 'person' ? items.length : people.length;
  const previews = mode === 'person'
    ? items.map((c, i) => previewOf({ ...c, date }, person, i, numbering))
    : people.map((p, i) => previewOf({ ...item, date }, p, i, numbering));

  const submit = (e) => {
    e.preventDefault();
    if (!rulesOk(e.currentTarget)) return;
    const body = mode === 'person'
      ? { mode, date, numbering, person: { name: person.name, nameEn: person.nameEn, gender: person.gender, linkCustomer: person.linked && !!person.customer, customer: person.linked && person.customer ? person.customer.id : null }, items: items.map(certBody) }
      : { mode, date, numbering, item: certBody(item), people: people.map((p) => ({ customer: p.customer ? p.customer.id : null, name: p.name, nameEn: p.nameEn, gender: p.gender })) };
    run(() => api('/api/v2/certificates/manual/bundle', { method: 'POST', body })).then((r) => setDone(r)).catch(() => {});
  };

  if (done) {
    const title = mode === 'person' ? `${person.name} - ${done.batchNo}` : `${t('bundle')} ${done.batchNo}`;
    return (
      <section className="card stack stack--full">
        <div className="alert alert--ok">✓ {t('bd_issued').replace('{n}', done.items.length).replace('{no}', done.batchNo)}</div>
        <BundleDownload certs={done.items} name={title} />
        <ul className="plain-list">{done.items.map((c) => <li key={c._id}><Link to={`/certificates/${c._id}`} dir="ltr">{c.cert_num}</Link> <span>{c.trainee_name} · {c.program_name}</span></li>)}</ul>
        <div className="row"><Link className="btn btn--ghost" to={`/certificates/bundle/${done.batchNo}`}>{t('bd_open')}</Link><button type="button" className="btn btn--ghost" onClick={() => { setDone(null); setItems([blankCert('diploma')]); setPeople([]); }}>{t('bd_another')}</button></div>
      </section>
    );
  }

  return (
    <form className="stack bundle-form" onSubmit={submit}>
      {mode === 'person' && (
        <section className="card form-grid">
          <h3 className="field--wide">① {t('bd_person')}</h3>
          <div className="field--wide link-box">
            <label className="check"><input type="checkbox" checked={person.linked} onChange={(e) => setPerson({ ...person, linked: e.target.checked, customer: e.target.checked ? person.customer : null })} /> {t('linkExisting')}</label>
            {person.linked && <CustomerPicker value={person.customer} onPick={pickPerson} />}
          </div>
          <Field label={`${t('name')} (AR)`}><input required data-rule="nameAr" value={person.name} onChange={setPersonField('name')} /></Field>
          <Field label={`${t('name')} (EN)`}><input required dir="ltr" data-rule="nameEn" value={person.nameEn} onChange={setPersonField('nameEn')} /></Field>
          <Field label={t('gender')} hint={t('genderWordingHint')}><select required value={person.gender} onChange={setPersonField('gender')}><option value="" disabled>{t('choose')}</option><option value="male">{t('male')}</option><option value="female">{t('female')}</option></select></Field>
          <Field label={t('date')}><input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        </section>
      )}

      {mode === 'person' && (
        <section className="card stack stack--full">
          <h3>② {t('bd_certs')} <small className="muted">({items.length})</small></h3>
          <div className="bundle-quick">
            <span>{t('bd_quick')}</span>
            <input type="number" min="1" max="30" value={quick.count} onChange={(e) => setQuick({ ...quick, count: e.target.value })} />
            <select value={quick.docType} onChange={(e) => setQuick({ ...quick, docType: e.target.value })}>{types.filter((x) => x.ready).map((x) => <option key={x.key} value={x.key}>{lang === 'en' ? x.en : x.ar}</option>)}</select>
            <button type="button" className="btn btn--ghost" onClick={() => setItems([...items, ...Array.from({ length: Math.min(30, Math.max(1, Number(quick.count) || 1)) }, () => blankCert(quick.docType))])}>+ {t('bd_add')}</button>
          </div>
          {items.map((c, i) => (
            <div key={c.id} className="bundle-card">
              <div className="bundle-card__head">
                <strong>#{i + 1}</strong>
                <div className="row">
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setItems([...items.slice(0, i + 1), { ...c, id: uid(), rows: c.rows.map((r) => ({ ...r })) }, ...items.slice(i + 1)])}>⧉ {t('bd_copy')}</button>
                  <button type="button" className="btn btn--ghost btn--sm" disabled={items.length < 2} onClick={() => setItems(items.filter((x) => x.id !== c.id))}>✕ {t('remove')}</button>
                </div>
              </div>
              <CertFields value={c} onChange={(v) => updateItem(c.id, v)} types={types} />
            </div>
          ))}
          <div className="row"><button type="button" className="btn btn--ghost" onClick={() => setItems([...items, blankCert(items[items.length - 1]?.docType || 'diploma')])}>+ {t('bd_addOne')}</button></div>
        </section>
      )}

      {mode === 'people' && (
        <section className="card stack stack--full">
          <h3>① {t('bd_theCert')}</h3>
          <CertFields value={item} onChange={setItem} types={types} />
          <Field label={t('date')}><input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        </section>
      )}

      {mode === 'people' && (
        <section className="card stack stack--full">
          <h3>② {t('bd_people')} <small className="muted">({people.length})</small></h3>
          <p className="muted"><small>{t('bd_peopleHint')}</small></p>
          {people.length > 0 && (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>#</th><th>{t('name')} (AR)</th><th>{t('name')} (EN)</th><th>{t('gender')}</th><th>{t('linkedCustomer')}</th><th /></tr></thead>
                <tbody>
                  {people.map((p, i) => (
                    <tr key={p.id}>
                      <td>{i + 1}</td>
                      <td><label><input required data-rule="nameAr" value={p.name} onChange={setPersonRow(p.id, 'name')} /></label></td>
                      <td><label><input required dir="ltr" data-rule="nameEn" value={p.nameEn} onChange={setPersonRow(p.id, 'nameEn')} /></label></td>
                      <td><select required value={p.gender} onChange={setPersonRow(p.id, 'gender')}><option value="" disabled>{t('choose')}</option><option value="male">{t('male')}</option><option value="female">{t('female')}</option></select></td>
                      <td>{p.customer ? <span className="pill pill--ok" dir="ltr">✓ {p.customer.customerNo}</span> : <small className="muted">{t('bd_notCustomer')}</small>}</td>
                      <td><button type="button" className="btn btn--ghost btn--sm" onClick={() => setPeople(people.filter((x) => x.id !== p.id))}>✕</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {picking && <div className="link-box"><CustomerPicker value={null} onPick={(c) => { if (c) { addPerson(c); setPicking(false); } }} /><div className="row"><button type="button" className="btn btn--ghost btn--sm" onClick={() => setPicking(false)}>{t('cancel')}</button></div></div>}
          <div className="row">
            <button type="button" className="btn btn--ghost" onClick={() => setPicking(true)}>+ {t('bd_addCustomer')}</button>
            <button type="button" className="btn btn--ghost" onClick={() => addPerson(null)}>+ {t('bd_addOutside')}</button>
          </div>
        </section>
      )}

      <section className="card form-grid">
        <h3 className="field--wide">③ {t('bd_numbers')}</h3>
        <Field label={t('certNumber')}>
          <select value={numbering.mode} onChange={(e) => setNumbering({ ...numbering, mode: e.target.value })}><option value="auto">{t('numberAuto')}</option><option value="manual">{t('bd_numberFrom')}</option></select>
        </Field>
        {numbering.mode === 'manual' && (
          <Field label={t('bd_firstNumber')} hint={count ? `${numberAt(numbering.start || 'X1', 0)} → ${numberAt(numbering.start || 'X1', count - 1)}` : ''}>
            <input required dir="ltr" value={numbering.start} onChange={(e) => setNumbering({ ...numbering, start: e.target.value })} placeholder="MT-M2511" pattern="[A-Za-z0-9][A-Za-z0-9\-]*[0-9]" />
          </Field>
        )}
      </section>

      {count > 0 && (
        <section className="card">
          <h3>④ {t('preview')} <small className="muted">({count})</small></h3>
          <Thumbs certs={previews} />
        </section>
      )}

      <ErrorBox error={error} />
      <div className="row"><button type="submit" className="btn btn--primary" disabled={busy || !count}>{t('bd_issue').replace('{n}', count)}</button></div>
    </form>
  );
}

// ---- a bundle again, later: its certificates and the download ----
export function BundlePage() {
  const { no } = useParams();
  const { t } = useI18n();
  const state = useLoad(`/api/v2/certificates/bundle/${encodeURIComponent(no)}`, [no]);
  return (
    <Loading state={state}>
      {(d) => (
        <>
          <div className="page-head"><div><Link to="/certificates" className="muted">← {t('certificatesNav')}</Link><h1 className="page-title">{t('bundle')} <span dir="ltr">{d.batchNo}</span> <small className="muted">({d.items.length})</small></h1></div></div>
          <section className="card stack stack--full"><BundleDownload certs={d.items} name={`${t('bundle')} ${d.batchNo}`} /></section>
          <section className="card"><Thumbs certs={d.items} /></section>
        </>
      )}
    </Loading>
  );
}
