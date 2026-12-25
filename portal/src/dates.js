// Dates as people read them: "28 أغسطس 2026" / "28 Aug 2026". The month is written out and the digits
// are the ones used for amounts: in Arabic-Indic digits the zero is a dot, and 2026/08/28 could not be read.
const day = { day: 'numeric', month: 'long', year: 'numeric' };
const locale = (lang) => (lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB');

export function dayText(v, lang) {
  if (!v) return '—';
  return new Date(v).toLocaleDateString(locale(lang), lang === 'ar' ? day : { dateStyle: 'medium' });
}

export function dateTimeText(v, lang) {
  if (!v) return '—';
  return new Date(v).toLocaleString(locale(lang), lang === 'ar' ? { ...day, hour: 'numeric', minute: '2-digit' } : { dateStyle: 'medium', timeStyle: 'short' });
}
