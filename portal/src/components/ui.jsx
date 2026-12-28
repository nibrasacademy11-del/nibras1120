import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, pickMessage } from '../api.js';
import { useI18n } from '../i18n.jsx';

// Loads data from the API and reloads on demand. Errors come back in the user's language.
export function useLoad(path, deps = []) {
  const { lang } = useI18n();
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const load = useCallback(() => {
    if (!path) return;
    setState((s) => ({ ...s, loading: true }));
    api(path)
      .then((data) => setState({ data, error: '', loading: false }))
      .catch((e) => setState({ data: null, error: pickMessage(e.message, lang), loading: false }));
  }, [path, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(load, [load, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, reload: load };
}

// Search while typing (24 Nov 2026): waits a quarter of a second after the last key, needs
// `min` letters or digits, and drops answers that arrive after a newer search started.
// pathFor(text) gives the API path for what was typed.
export function useLiveSearch(pathFor, { min = 2, delay = 250 } = {}) {
  const { lang } = useI18n();
  const [q, setQ] = useState('');
  const [state, setState] = useState({ items: null, loading: false, error: '' });
  const [tick, setTick] = useState(0);
  const seq = useRef(0);
  const text = q.trim();
  const enough = text.replace(/\s/g, '').length >= min;
  useEffect(() => {
    const my = ++seq.current;
    if (!enough) { setState({ items: null, loading: false, error: '' }); return undefined; }
    setState((s) => ({ ...s, loading: true }));
    const timer = setTimeout(() => {
      api(pathFor(text))
        .then((d) => { if (my === seq.current) setState({ items: d.items || [], loading: false, error: '', data: d }); })
        .catch((e) => { if (my === seq.current) setState({ items: [], loading: false, error: pickMessage(e.message, lang) }); });
    }, delay);
    return () => clearTimeout(timer);
  }, [text, enough, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return { q, setQ, enough, ...state, reload: () => setTick((n) => n + 1) };
}

// Calls fn(text) a quarter of a second after the person stops typing (not on the first render)
export function useTyped(value, fn, delay = 250) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    const timer = setTimeout(() => fn(String(value || '').trim()), delay);
    return () => clearTimeout(timer);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
}

// The filter of a list, kept in the address (28 Dec 2026): a link opens the list on exactly what it
// counted, and going back finds it as it was. defaults: { status: '', page: 1 }.
export function useUrlFilter(defaults) {
  const [params, setParams] = useSearchParams();
  const f = {};
  for (const [k, d] of Object.entries(defaults)) {
    const v = params.get(k);
    f[k] = v === null ? d : typeof d === 'number' ? parseInt(v, 10) || d : v;
  }
  const set = (patch) => {
    const next = new URLSearchParams(params);
    const all = 'page' in defaults && !('page' in patch) ? { ...patch, page: defaults.page } : patch;
    for (const [k, v] of Object.entries(all)) { if (v === defaults[k]) next.delete(k); else next.set(k, String(v)); }
    setParams(next, { replace: true });
  };
  return [f, set];
}

// The same spelling rules as the server (lib/looseMatch): أ إ آ ا, ة ه, ى ي, ؤ و, ئ ي, Arabic digits
export function loose(s) {
  return String(s || '').toLowerCase()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و')
    .replace(/\s+/g, ' ').trim();
}
// Words typed in any order, each found in the text (a part of a word is enough)
export const looseHas = (text, typed) => { const h = loose(text); return loose(typed).split(' ').filter(Boolean).every((w) => h.includes(w)); };

// Runs a form action with a busy flag and a translated error
// Money going out of an account: when it holds less than the amount the server says so, and the person
// decides whether to record it anyway
export async function sendMoneyOut(url, body, t, lang) {
  try {
    return await api(url, { method: 'POST', body });
  } catch (e) {
    if (e.code !== 'LOW_BALANCE' || !window.confirm(`${pickMessage(e.message, lang)}\n\n${t('lowBalanceAsk')}`)) throw e;
    return api(url, { method: 'POST', body: { ...body, allowNegative: true } });
  }
}

export function useAction() {
  const { lang } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = useCallback(async (fn) => {
    setBusy(true);
    setError('');
    try {
      return await fn();
    } catch (e) {
      setError(pickMessage(e.message, lang));
      throw e;
    } finally {
      setBusy(false);
    }
  }, [lang]);
  return { busy, error, setError, run };
}

export function Modal({ title, onClose, children, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className={`modal${wide ? ' modal--wide' : ''}`} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="modal-head">
        <h2>{title}</h2>
        <button type="button" className="icon-btn" aria-label="Close" onClick={onClose} title="إغلاق">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
        </button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}

export function Field({ label, children, wide, hint }) {
  return (
    <label className={`field${wide ? ' field--wide' : ''}`}>
      {label}
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export const ErrorBox = ({ error }) => (error ? <div className="alert alert--error" role="alert">{error}</div> : null);

export function Loading({ state, children }) {
  const { t } = useI18n();
  if (state.error) return <div className="alert alert--error">{state.error}</div>;
  // A soft placeholder in the shape of content, instead of a bare "loading" line
  if (!state.data) {
    return (
      <div className="skeleton" aria-busy="true">
        <span className="sr-only" role="status">{t('loading')}</span>
        <div className="sk sk--title" /><div className="sk" /><div className="sk" /><div className="sk sk--short" />
      </div>
    );
  }
  return <div className="fade-in">{children(state.data)}</div>;
}

const STATUS_TONE = { customer: 'ok', interested: 'gold', lead: 'info', lost: 'warn', inactive: 'muted', merged: 'muted', approved: 'ok', pending: 'gold', rejected: 'warn', revoked: 'muted', cancelled: 'muted', expired: 'muted', open: 'gold', done: 'ok', active: 'ok', left: 'muted' };
export function Pill({ tone, value, children }) {
  return <span className={`pill pill--${tone || STATUS_TONE[value] || 'muted'}`}>{children}</span>;
}

// Active staff list for owner / assignee / transfer pickers, loaded once per page
let staffCache = null;
export function useStaff() {
  const [staff, setStaff] = useState(staffCache || []);
  useEffect(() => {
    if (staffCache) return;
    api('/api/v2/staff').then((d) => { staffCache = d.items; setStaff(d.items); }).catch(() => {});
  }, []);
  return staff;
}

// teamIds: when given, only people in those teams (and me) are offered: a team leader's own team
// An employee picker you can type in (24 Nov 2026): the list narrows while typing (name in Arabic
// or English, any spelling), arrows and Enter pick, Escape closes. teamIds: only people in those
// teams (and me) are offered, a team leader's own team.
export function StaffSelect({ value, onChange, allowEmpty, exclude = [], required, teamIds, meId }) {
  const all = useStaff();
  const { t, lang } = useI18n();
  const staff = (teamIds ? all.filter((s) => s.id === meId || s.id === value || (s.team && teamIds.includes(String(s.team)))) : all).filter((s) => !exclude.includes(s.id));
  const nameOf = (s) => (lang === 'en' && s.nameEn ? s.nameEn : s.name);
  const chosen = staff.find((s) => s.id === value) || all.find((s) => s.id === value);
  const [text, setText] = useState(null); // null: not typing, the chosen name shows
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef(null);
  const shown = (text ? staff.filter((s) => looseHas(`${s.name} ${s.nameEn || ''}`, text)) : staff).slice(0, 50);
  const pick = (id) => { onChange(id); setText(null); setOpen(false); };
  useEffect(() => {
    const away = (e) => { if (box.current && !box.current.contains(e.target)) { setOpen(false); setText(null); } };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, []);
  const key = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, shown.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
    else if (e.key === 'Enter' && open) { e.preventDefault(); if (shown[hi]) pick(shown[hi].id); }
    else if (e.key === 'Escape') { setOpen(false); setText(null); }
  };
  return (
    <div className="combo" ref={box}>
      <input
        value={text ?? (chosen ? nameOf(chosen) : '')} placeholder={allowEmpty ? t('none') : t('cb_pick')} autoComplete="off"
        required={required && !value} onFocus={(e) => { setOpen(true); e.target.select(); }}
        onChange={(e) => { setText(e.target.value); setOpen(true); setHi(0); }} onKeyDown={key}
      />
      {open && (
        <ul className="combo__list" role="listbox">
          {allowEmpty && <li role="option" aria-selected={!value} className={!value ? 'on' : ''} onMouseDown={(e) => { e.preventDefault(); pick(''); }}>{t('none')}</li>}
          {shown.map((s, i) => (
            <li key={s.id} role="option" aria-selected={s.id === value} className={`${i === hi ? 'hi' : ''}${s.id === value ? ' on' : ''}`} onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); pick(s.id); }}>{nameOf(s)}</li>
          ))}
          {!shown.length && <li className="muted">{t('noResults')}</li>}
        </ul>
      )}
    </div>
  );
}

export function EnumSelect({ group, options, value, onChange, allowEmpty, emptyLabel }) {
  const { en } = useI18n();
  return (
    <select value={value || ''} onChange={(e) => onChange(e.target.value)}>
      {allowEmpty && <option value="">{emptyLabel || '—'}</option>}
      {options.map((o) => <option key={o} value={o}>{en(group, o)}</option>)}
    </select>
  );
}

// Turns a <input type="datetime-local"> value into ISO and back
export const toLocalInput = (v) => {
  if (!v) return '';
  const d = new Date(v);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export const fromLocalInput = (v) => (v ? new Date(v).toISOString() : null);

export function Pager({ page, total, limit, onPage }) {
  const { t } = useI18n();
  const pages = Math.max(Math.ceil((total || 0) / (limit || 1)), 1);
  if (pages <= 1) return null;
  return (
    <div className="pager">
      <button type="button" className="btn btn--small btn--ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginInlineEnd: 4 }}><polyline points="9 18 15 12 9 6"></polyline></svg>
        <span>{t('prev')}</span>
      </button>
      <span>{page} / {pages}</span>
      <button type="button" className="btn btn--small btn--ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        <span>{t('next')}</span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginInlineStart: 4 }}><polyline points="15 18 9 12 15 6"></polyline></svg>
      </button>
    </div>
  );
}
