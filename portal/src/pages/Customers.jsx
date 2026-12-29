import { BulkActions, CustomersView, ReadyLists } from './Crm360.jsx';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useI18n } from '../i18n.jsx';
import { EnumSelect, ErrorBox, Field, Loading, Modal, Pager, Pill, StaffSelect, useAction, useLoad, useStaff, useTyped } from '../components/ui.jsx';
import CountrySelect from '../components/CountrySelect.jsx';
import { Taken, TakenMark, useDuplicates } from '../components/Duplicates.jsx';
import { ProfileRequestsBanner } from './ProfileRequests.jsx';
import { rulesOk } from '../rules.js';

const STATUSES = ['lead', 'interested', 'customer', 'lost', 'inactive'];
export const SOURCES = ['website', 'facebook', 'instagram', 'tiktok', 'snapchat', 'google', 'whatsapp', 'phone', 'referral', 'walk_in', 'corporate', 'event', 'other'];

// While the owner types a number: is it free? (asked half a second after typing stops)
export function NumberCheck({ value, except }) {
  const { t } = useI18n();
  const [state, setState] = useState(null);
  useEffect(() => {
    setState(null);
    if (!value.trim()) return undefined;
    let live = true;
    const q = new URLSearchParams({ no: value, except: except || '' });
    const timer = setTimeout(() => {
      api('/api/v2/customers/number-free?' + q).then((r) => live && setState(r)).catch((e) => live && setState({ free: false, message: e.message }));
    }, 500);
    return () => { live = false; clearTimeout(timer); };
  }, [value, except]);
  if (!state) return null;
  return state.free ? <small className="ok">✓ {t('numberFree')} <span dir="ltr">{state.number}</span></small> : <small className="error-text">{state.message}</small>;
}

export function CustomerForm({ onClose, onCreated }) {
  const { t, en } = useI18n();
  const { can, me } = useAuth();
  const typesNumber = ['super_admin', 'assistant'].includes(me?.user?.role);
  const [f, setF] = useState({ customerNo: '', nameAr: '', nameEn: '', phone: '', email: '', whatsapp: '', country: '', city: '', source: 'phone', sourceDetail: '', status: 'lead', nationality: '', nationalId: '', passport: '', owner: '' });
  const { busy, error, run } = useAction();
  const set = (k) => (e) => setF({ ...f, [k]: e.target ? e.target.value : e });
  const canAssign = can('customers.manage', 'team');
  const canIdentity = can('customer_identity.create');
  const same = useDuplicates({ phone: f.phone, whatsapp: f.whatsapp, email: f.email, nationalId: f.nationalId, passport: f.passport });
  const strong = same.matches.some((m) => m.strong);
  const blocked = same.matches.length > 0 && (strong || !same.canConfirm);

  async function submit(confirm) {
    try {
      const body = {
        nameAr: f.nameAr, nameEn: f.nameEn, country: f.country, source: f.source, sourceDetail: f.sourceDetail, status: f.status,
        contact: { phone: f.phone, email: f.email, whatsapp: f.whatsapp, city: f.city },
        identity: canIdentity ? { nationality: f.nationality, nationalId: f.nationalId, passport: f.passport } : undefined,
        owner: f.owner || undefined,
        customerNo: typesNumber && f.customerNo.trim() ? f.customerNo.trim() : undefined,
        confirmNotDuplicate: confirm === true
      };
      const d = await run(() => api('/api/v2/customers', { method: 'POST', body }));
      onCreated(d.item);
    } catch { /* shown in the form */ }
  }

  return (
    <Modal title={t('newCustomer')} onClose={onClose} wide>
      <form className="form-grid" onSubmit={(e) => { e.preventDefault(); if (rulesOk(e.currentTarget)) submit(same.matches.length > 0); }}>
        {typesNumber && <Field label={t('customerNo')} hint={t('customerNoHint')}><input dir="ltr" data-rule="customerNo" value={f.customerNo} onChange={set('customerNo')} placeholder={t('customerNoAuto')} /><NumberCheck value={f.customerNo} /></Field>}
        <Field label={`${t('nameAr')} *`}><input required data-rule="nameAr" value={f.nameAr} onChange={set('nameAr')} /></Field>
        <Field label={t('nameEn')}><input dir="ltr" data-rule="nameEn" value={f.nameEn} onChange={set('nameEn')} /></Field>
        <Field label={t('phone')}><input dir="ltr" inputMode="tel" data-rule="phone" value={f.phone} onChange={set('phone')} /><TakenMark matches={same.matches} field="phone" /></Field>
        <Field label={t('email')}><input dir="ltr" type="email" data-rule="email" value={f.email} onChange={set('email')} /><TakenMark matches={same.matches} field="email" /></Field>
        <Field label={t('whatsapp')}><input dir="ltr" data-rule="phone" value={f.whatsapp} onChange={set('whatsapp')} /><TakenMark matches={same.matches} field="whatsapp" /></Field>
        <Taken {...same} />
        <Field label={t('country')}><CountrySelect value={f.country} onChange={set('country')} /></Field>
        <Field label={t('city')}><input value={f.city} onChange={set('city')} /></Field>
        <Field label={t('source')}><EnumSelect group="source" options={SOURCES} value={f.source} onChange={set('source')} /></Field>
        <Field label={t('sourceDetail')}><input value={f.sourceDetail} onChange={set('sourceDetail')} /></Field>
        <Field label={t('status')}><EnumSelect group="status" options={STATUSES.filter((s) => s !== 'lost')} value={f.status} onChange={set('status')} /></Field>
        {canIdentity && (
          <>
            <Field label={t('nationality')}><CountrySelect value={f.nationality} onChange={set('nationality')} /></Field>
            <Field label={t('nationalId')}><input dir="ltr" autoComplete="off" data-rule="nationalId" value={f.nationalId} onChange={set('nationalId')} /><TakenMark matches={same.matches} field="nationalId" /></Field>
            <Field label={t('passport')}><input dir="ltr" autoComplete="off" data-rule="passport" value={f.passport} onChange={set('passport')} /><TakenMark matches={same.matches} field="passport" /></Field>
          </>
        )}
        {canAssign && <Field label={t('owner')}><StaffSelect value={f.owner} onChange={set('owner')} allowEmpty teamIds={can('customers.manage', 'all') ? undefined : me.user.teamIds || []} meId={me.user.id} /></Field>}

        <div className="field--wide"><ErrorBox error={error} /></div>
        <div className="row field--wide">
          <button className="btn btn--primary" disabled={busy || blocked}>{busy ? t('saving') : same.matches.length && !blocked ? t('createAnyway') : t('save')}</button>
          <button type="button" className="btn btn--ghost" onClick={onClose}>{t('cancel')}</button>
        </div>
        <p className="muted field--wide">{en('section', 'contact')}: {t('phone')} / {t('email')} — {t('required')}</p>
      </form>
    </Modal>
  );
}

function AssignBar({ ids, onDone }) {
  const { t } = useI18n();
  const { can, me } = useAuth();
  // a team leader moves customers only between the members of their team
  const teamIds = can('customers.manage', 'all') ? undefined : me.user.teamIds || [];
  const [to, setTo] = useState('');
  const [even, setEven] = useState([]);
  const [mode, setMode] = useState('one');
  const { busy, error, run } = useAction();
  const submit = async () => {
    const body = mode === 'one' ? { customerIds: ids, to } : { customerIds: ids, strategy: 'even', employees: even };
    await run(() => api('/api/v2/customers/assign', { method: 'POST', body }));
    onDone();
  };
  return (
    <div className="card assign-bar">
      <strong>{ids.length} {t('selected')}</strong>
      <select value={mode} onChange={(e) => setMode(e.target.value)}>
        <option value="one">{t('assignSelected')}</option>
        <option value="even">{t('assignEven')}</option>
      </select>
      {mode === 'one' ? <StaffSelect value={to} onChange={setTo} teamIds={teamIds} meId={me.user.id} /> : (
        <StaffMulti value={even} onChange={setEven} teamIds={teamIds} meId={me.user.id} />
      )}
      <button type="button" className="btn btn--primary" disabled={busy || (mode === 'one' ? !to : even.length < 1)} onClick={() => submit().catch(() => {})}>{t('confirm')}</button>
      <ErrorBox error={error} />
    </div>
  );
}

function StaffMulti({ value, onChange, teamIds, meId }) {
  const { lang } = useI18n();
  const all = useStaff() || [];
  const staff = teamIds ? all.filter((s) => s.id === meId || (s.team && teamIds.includes(String(s.team)))) : all;
  return (
    <select multiple size={4} value={value} onChange={(e) => onChange([...e.target.selectedOptions].map((o) => o.value))}>
      {(staff || []).map((s) => <option key={s.id} value={s.id}>{lang === 'en' && s.nameEn ? s.nameEn : s.name}</option>)}
    </select>
  );
}

// The flexible search (21 Nov 2026): every customer, found even when what is typed is a little
// off; each result says whether it matches exactly or is close. A file the searcher cannot open
// shows the name, the number and who the customer is with, and asks for access from the file.
export function SmartSearch() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [state, setState] = useState({ loading: false, items: null });
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) { setState({ loading: false, items: null }); return undefined; }
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    const timer = setTimeout(() => {
      api('/api/v2/customers/search?' + new URLSearchParams({ q: text })).then((r) => live && setState({ loading: false, items: r.items })).catch(() => live && setState({ loading: false, items: [] }));
    }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [q]);
  const on = { customerNo: t('ss_onNumber'), phone: t('ss_onPhone'), name: t('ss_onName'), email: t('ss_onEmail'), identity: t('ss_onIdentity') };
  return (
    <section className="card smart-search">
      <label className="smart-search__box">
        <span className="smart-search__icon" aria-hidden="true">⌕</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('ss_placeholder')} autoComplete="off" />
        {state.loading && <small className="muted">…</small>}
      </label>
      <p className="muted"><small>{t('ss_hint')}</small></p>
      {state.items && (!state.items.length ? <p className="muted">{t('noResults')}</p> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>{t('customerNo')}</th><th>{t('name')}</th><th>{t('phone')} / {t('email')}</th><th>{t('owner')}</th><th>{t('ss_match')}</th><th /></tr></thead>
            <tbody>
              {state.items.map((c) => (
                <tr key={c.id} className="clickable" onClick={() => navigate('/customers/' + c.id)}>
                  <td dir="ltr" className="nowrap">{c.customerNo}</td>
                  <td><strong>{c.name}</strong>{c.nameEn ? <><br /><small className="muted" dir="ltr">{c.nameEn}</small></> : null}</td>
                  <td>{c.contact ? <span dir="ltr">{[c.contact.phone, c.contact.email].filter(Boolean).join(' · ') || '—'}</span> : <small className="muted">{t('ss_hidden')}</small>}</td>
                  <td>{c.owner ? c.owner.name : t('unassigned')}{c.team?.name ? <><br /><small className="muted">{c.team.name}</small></> : null}</td>
                  <td><span className={'pill ' + (c.match === 'exact' ? 'pill--ok' : 'pill--gold')}>{c.match === 'exact' ? t('ss_exact') : t('ss_close')}</span> <small className="muted">{on[c.matchedOn] || ''}</small></td>
                  <td>{c.access === 'basic' ? <span className="btn btn--small btn--ghost">{t('requestAccess')}</span> : <span className="btn btn--small btn--ghost">{t('open_file')}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  );
}

export default function Customers() {
  const { t, en, fmtDay } = useI18n();
  const { can, me } = useAuth();
  const searchesAll = ['super_admin', 'assistant', 'team_manager', 'team_leader', 'customer_service'].includes(me?.user?.role);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  useTyped(q, (v) => { if (v !== (params.get('q') || '')) setParam('q', v); });
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState([]);
  const page = parseInt(params.get('page') || '1', 10);
  const tab = ['forms', 'accounts'].includes(params.get('tab')) ? params.get('tab') : '';
  const query = new URLSearchParams(params);
  query.set('limit', '50');
  query.set('counts', '1');
  const state = useLoad(`/api/v2/customers?${query}`);
  const canAssign = can('customers.manage', 'team');
  const canSelect = canAssign || can('tasks.create');

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== 'page') next.delete('page');
    setParams(next);
    setSelected([]);
  };
  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  return (
    <>
      <div className="page-head">
        <h1 className="page-title">{t('customers')}</h1>
        <div className="row">
          <CustomersView on="list" />
          {can('customers.manage', 'all') && <Link className="btn btn--ghost" to="/duplicates">{t('duplicates')}</Link>}
          {can('customers.create') && <button type="button" className="btn btn--primary" onClick={() => setCreating(true)}>+ {t('newCustomer')}</button>}
        </div>
      </div>
      <ProfileRequestsBanner />
      {searchesAll && <SmartSearch />}

      <div className="tabs" role="tablist">
        {[['', 'cu_tabAll', 'all'], ['forms', 'cu_tabForms', 'forms'], ['accounts', 'cu_tabAccounts', 'accounts']].map(([k, label, n]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={`tab${tab === k ? ' active' : ''}`} onClick={() => setParam('tab', k)}>{t(label)}{state.data?.counts && <span className="tab__n">{state.data.counts[n]}</span>}</button>
        ))}
      </div>
      {tab && <p className="muted">{t(tab === 'forms' ? 'cu_formsHint' : 'cu_accountsHint')}</p>}

      <form className="card filters" onSubmit={(e) => { e.preventDefault(); setParam('q', q.trim()); }}>
        <Field label={t('search')}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchHint')} /></Field>
        <Field label={t('status')}><EnumSelect group="status" options={STATUSES} value={params.get('status')} onChange={(v) => setParam('status', v)} allowEmpty emptyLabel={t('all')} /></Field>
        <Field label={t('source')}><EnumSelect group="source" options={SOURCES} value={params.get('source')} onChange={(v) => setParam('source', v)} allowEmpty emptyLabel={t('all')} /></Field>
        <Field label={t('owner')}>
          <select value={params.get('mine') ? 'mine' : params.get('unassigned') ? 'none' : ''} onChange={(e) => { const v = e.target.value; const next = new URLSearchParams(params); next.delete('mine'); next.delete('unassigned'); next.delete('page'); if (v === 'mine') next.set('mine', '1'); if (v === 'none') next.set('unassigned', '1'); setParams(next); }}>
            <option value="">{t('all')}</option>
            <option value="mine">{t('mine')}</option>
            {canAssign && <option value="none">{t('unassigned')}</option>}
          </select>
        </Field>
        <button className="btn btn--primary">{t('apply')}</button>
      </form>

      {params.get('ad') && <div className="ready-lists"><span className="chip chip--on">{t('cu_fromAd')}</span><button type="button" className="link" onClick={() => setParam('ad', '')}>{t('cu_clear')}</button></div>}
      <ReadyLists value={params.get('list') || ''} onChange={(v) => setParam('list', v)} />
      {canAssign && selected.length > 0 && <AssignBar ids={selected} onDone={() => { setSelected([]); state.reload(); }} />}
      {selected.length > 0 && <div className="card assign-bar"><strong>{selected.length} {t('selected')}</strong><BulkActions ids={selected} onDone={() => { setSelected([]); state.reload(); }} /></div>}

      <section className="card">
        <Loading state={state}>
          {(d) => { const showAccounts = d.items.some((c) => c.account !== undefined); const plain = !tab; return (!d.items.length ? <p className="muted">{t('noResults')}</p> : (
            <>
              <div className="table-wrap table-wrap--cards cu-cards">
                <table className="table table--hover">
                  <thead>
                    <tr>
                      {canSelect && <th />}
                      <th>{t('customerNo')}</th><th>{t('name')}</th><th>{t('phone')}</th>
                      {tab === 'forms' && <><th>{t('cu_formProgram')}</th><th>{t('cu_formAt')}</th></>}
                      {tab === 'accounts' && <><th>{t('cu_accountEmail')}</th><th>{t('cu_accountSince')}</th></>}
                      <th>{t('status')}</th><th>{t('owner')}</th>
                      {plain && <><th>{t('source')}</th><th>{t('registeredAt')}</th><th>{t('nextFollowUp')}</th></>}
                      {showAccounts && <th>{t('ca_col')}</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {d.items.map((c) => (
                      <tr key={c.id} onClick={() => navigate(`/customers/${c.id}`)}>
                        {canSelect && <td className="cell-pick" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={c.customerNo} checked={selected.includes(c.id)} onChange={() => toggle(c.id)} /></td>}
                        <td data-label={t('customerNo')} className="nowrap"><bdi dir="ltr">{c.customerNo}</bdi></td>
                        <td className="cell-name"><strong>{c.nameAr || c.name}</strong>{c.tags && c.tags.length > 0 && <div className="tags">{c.tags.map((x) => <span key={x} className="tag">{x}</span>)}</div>}</td>
                        <td data-label={t('phone')} className="nowrap"><bdi dir="ltr">{c.contact ? c.contact.phone : '—'}</bdi></td>
                        {tab === 'forms' && c.form && <><td data-label={t('cu_formProgram')}>{c.form.program || '—'}</td><td data-label={t('cu_formAt')} className="nowrap">{fmtDay(c.form.at)}</td></>}
                        {tab === 'accounts' && c.account !== undefined && <><td data-label={t('cu_accountEmail')}><bdi dir="ltr" className="email-cell">{c.account?.email || '—'}</bdi></td><td data-label={t('cu_accountSince')} className="nowrap">{c.account ? fmtDay(c.account.since) : '—'}</td></>}
                        <td className="cell-status"><Pill value={c.status}>{en('status', c.status)}</Pill></td>
                        <td data-label={t('owner')}>{c.owner ? c.owner.name : <span className="muted">{t('unassigned')}</span>}</td>
                        {plain && (
                          <>
                            <td data-label={t('source')} className="cell-extra">{en('source', c.source)}</td>
                            <td data-label={t('registeredAt')} className="nowrap">{fmtDay(c.registeredAt)}</td>
                            <td data-label={t('nextFollowUp')} className={`nowrap${c.nextFollowUpAt ? '' : ' cell-extra'}`}>{c.nextFollowUpAt ? fmtDay(c.nextFollowUpAt) : '—'}</td>
                          </>
                        )}
                        {showAccounts && <td data-label={t('ca_col')} className="nowrap cell-extra">{!c.account ? <span className="muted">{t('ca_none_short')}</span> : <Pill tone={{ verified: 'ok', temporary: 'warn', unverified: 'muted', disabled: 'muted' }[c.account.state]}>{t({ verified: 'ca_verified', temporary: 'ca_temporary', unverified: 'ca_notVerified', disabled: 'inactive' }[c.account.state])}</Pill>}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted">{t('total')}: {d.total}</p>
              <Pager page={page} total={d.total} limit={d.limit} onPage={(p) => setParam('page', String(p))} />
            </>
          )); }}
        </Loading>
      </section>

      {creating && <CustomerForm onClose={() => setCreating(false)} onCreated={(c) => navigate(`/customers/${c.id}`)} />}
    </>
  );
}
