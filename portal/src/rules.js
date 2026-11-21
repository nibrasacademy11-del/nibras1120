// The input rules in the staff portal (assets/js/input-rules.js, shared with the website and the
// server). A field with data-rule shows, while typing, a message under it when it holds the wrong
// letters; rulesOk(form) checks a form before it is sent and points at the first wrong field.
// The message is drawn by CSS from an attribute on the field's label, so React's DOM is untouched.
import '../../assets/js/input-rules.js';

const R = window.NibrasRules;
const lang = () => (document.documentElement.lang === 'en' ? 'en' : 'ar');
const holder = (el) => el.closest('label') || el.parentElement;

function mark(el, msg) {
  const h = holder(el);
  if (msg) {
    h.setAttribute('data-rule-msg', msg[lang()]);
    el.setAttribute('aria-invalid', 'true');
  } else {
    h.removeAttribute('data-rule-msg');
    el.removeAttribute('aria-invalid');
  }
}

let attached = false;
export function attachRuleHints() {
  if (attached || !R) return;
  attached = true;
  document.addEventListener('input', (e) => {
    const el = e.target;
    const kind = el && el.dataset && el.dataset.rule;
    if (!kind) return;
    const block = R.blocks[kind];
    mark(el, block && block.test(el.value) ? R.MESSAGES[kind] : null);
  });
  document.addEventListener('focusout', (e) => {
    const el = e.target;
    const kind = el && el.dataset && el.dataset.rule;
    if (!kind || !el.value) return;
    const r = R.check(kind, el.value);
    mark(el, r.ok ? null : r.message);
  });
}

// true when every rule field of the form is right
export function rulesOk(form) {
  if (!R || !form) return true;
  let first = null;
  form.querySelectorAll('[data-rule]').forEach((el) => {
    if (!el.value) return;
    const r = R.check(el.dataset.rule, el.value);
    mark(el, r.ok ? null : r.message);
    if (!r.ok && !first) first = el;
  });
  if (first) first.focus();
  return !first;
}

// the cleaned value (Arabic digits to 0-9, spaces, English capitals); the value itself if wrong
export const cleanValue = (kind, value) => {
  if (!R || !value) return value;
  const r = R.check(kind, value);
  return r.ok ? r.value : value;
};
