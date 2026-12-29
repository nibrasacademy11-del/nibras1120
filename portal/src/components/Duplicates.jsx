// "Already registered": while a number, an email or an identity number is typed, the portal says at once
// if it is somebody's already, who that is and which employee they are with (29 Dec 2026)
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';

const NONE = { matches: [], canConfirm: false };
const digits = (v) => String(v || '').replace(/[^\d٠-٩]/g, '').length;
const worthAsking = (v) => [v.phone, v.phone2, v.whatsapp].some((p) => digits(p) >= 8) || /^\S+@\S+\.\S{2,}$/.test(String(v.email || '').trim()) || digits(v.nationalId) >= 6 || String(v.passport || '').trim().length >= 6;

// typed: { phone, phone2, whatsapp, email, nationalId, passport }; for a file being edited, pass its id
// and only what changed
export function useDuplicates(typed, excludeId) {
  const [state, setState] = useState(NONE);
  const key = JSON.stringify(typed);
  useEffect(() => {
    setState(NONE);
    const body = JSON.parse(key);
    if (!worthAsking(body)) return undefined;
    let live = true;
    const timer = setTimeout(() => {
      api('/api/v2/customers/check-duplicates', { method: 'POST', body: { ...body, excludeId } }).then((r) => live && setState(r)).catch(() => { /* asked again when it is saved */ });
    }, 450);
    return () => { live = false; clearTimeout(timer); };
  }, [key, excludeId]);
  return state;
}

// The short line under the field itself
export function TakenMark({ matches, field }) {
  const { t } = useI18n();
  return matches.some((m) => m.from.includes(field)) ? <small className="error-text" role="alert">{t('du_short')}</small> : null;
}

// Who has it, one line for each file, with the way to them. editing: a file that exists already, where
// a second number or WhatsApp may be shared at home and only the mobile and the email are refused
export function Taken({ matches, canConfirm, editing }) {
  const { t } = useI18n();
  if (!matches.length) return null;
  const strong = matches.some((m) => m.strong);
  const main = matches.some((m) => m.from.includes('phone') || m.from.includes('email'));
  const note = strong ? 'strongDuplicate' : editing ? (main && !canConfirm ? 'du_cannotEdit' : 'du_check') : canConfirm ? 'du_can' : 'du_cannot';
  return (
    <div className="taken field--wide" role="status">
      {matches.map((m) => (
        <div key={m.id} className="taken__row">
          <div>
            <strong>{m.from.map((f) => t(`du_${f}`)).join('، ')}</strong>
            <span><bdi>{m.name}</bdi> · <bdi dir="ltr">{m.customerNo}</bdi> · {m.owner?.name ? t('du_with').replace('{name}', m.owner.name) : t('unassigned')}</span>
          </div>
          <Link className="btn btn--small btn--ghost" to={`/customers/${m.id}`}>{t(m.access === 'basic' ? 'du_ask' : 'du_open')}</Link>
        </div>
      ))}
      <p>{t(note)}</p>
    </div>
  );
}
