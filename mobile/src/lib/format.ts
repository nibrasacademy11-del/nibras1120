// Dates, money and counts the way the design writes them: Arabic words, Latin digits, and the
// academy's own time (Riyadh), which the lectures are planned in.
import type { Lang } from './i18n';

export const TZ = 'Asia/Riyadh';
const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Riyadh is UTC+3 all year, so the clock parts are read from a shifted UTC date (no Intl needed)
const SHIFT = 3 * 3600e3;
export function parts(d: string | number | Date) {
  const x = new Date(new Date(d).getTime() + SHIFT);
  return { y: x.getUTCFullYear(), m: x.getUTCMonth(), d: x.getUTCDate(), wd: x.getUTCDay(), h: x.getUTCHours(), min: x.getUTCMinutes() };
}
export const dayKey = (d: string | number | Date) => { const p = parts(d); return `${p.y}-${String(p.m + 1).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`; };
export const todayKey = () => dayKey(Date.now());
// "2026-12-31" + "16:30" in Riyadh → the moment itself
export const moment = (day: string, time = '12:00') => new Date(new Date(`${day}T${time}:00Z`).getTime() - SHIFT);
export const addDays = (key: string, n: number) => dayKey(moment(key).getTime() + n * 864e5);

// The week starts on Sunday
export const weekStart = (key: string) => addDays(key, -parts(moment(key)).wd);
export const monthName = (m: number, lang: Lang = 'ar') => (lang === 'ar' ? MONTHS_AR : MONTHS_EN)[m];
export const dayName = (d: string | number | Date, lang: Lang = 'ar') => (lang === 'ar' ? DAYS_AR : DAYS_EN)[parts(d).wd];
export const dayShort = (d: string | number | Date, lang: Lang = 'ar') => (lang === 'ar' ? dayName(d).replace(/^ال/, '') : dayName(d, 'en').slice(0, 3));

export function time(d: string | number | Date, lang: Lang = 'ar', long = false) {
  const { h, min } = parts(d);
  const pm = h >= 12;
  const t = `${h % 12 || 12}:${String(min).padStart(2, '0')}`;
  if (lang === 'en') return `${t}\u00a0${pm ? 'PM' : 'AM'}`;
  return `${t}\u00a0${long ? (pm ? 'مساءً' : 'صباحاً') : pm ? 'م' : 'ص'}`;
}
export function date(d: string | number | Date, lang: Lang = 'ar', { year = 'auto', day = false }: { year?: 'auto' | boolean; day?: boolean } = {}) {
  const p = parts(d);
  const withYear = year === true || (year === 'auto' && p.y !== parts(Date.now()).y);
  return `${day ? dayName(d, lang) + ' ' : ''}${p.d} ${monthName(p.m, lang)}${withYear ? ' ' + p.y : ''}`;
}
// today, tomorrow, yesterday, a weekday within a week, else the date
export function near(d: string | number | Date, lang: Lang = 'ar', slang = false) {
  const diff = Math.round((moment(dayKey(d)).getTime() - moment(todayKey()).getTime()) / 864e5);
  if (diff === 0) return lang === 'en' ? 'Today' : slang ? 'النهارده' : 'اليوم';
  if (diff === 1) return lang === 'en' ? 'Tomorrow' : slang ? 'بكرة' : 'غداً';
  if (diff === -1) return lang === 'en' ? 'Yesterday' : slang ? 'امبارح' : 'أمس';
  if (diff > 1 && diff < 7) return dayName(d, lang);
  return date(d, lang);
}
export function ago(d: string | number | Date, lang: Lang = 'ar', slang = false) {
  const m = Math.floor((Date.now() - new Date(d).getTime()) / 60000);
  if (m < 1) return lang === 'en' ? 'Now' : slang ? 'دلوقتي' : 'الآن';
  if (m < 60) return lang === 'en' ? `${m} min ago` : slang ? `من ${m} دقيقة` : `قبل ${m} دقيقة`;
  if (dayKey(d) === todayKey()) return time(d, lang);
  return `${near(d, lang, slang)} ${time(d, lang)}`;
}

export const num = (n: number | string | null | undefined, digits = 2) => {
  const v = Math.round(Number(n || 0) * 10 ** digits) / 10 ** digits;
  const [a, b] = String(Math.abs(v)).split('.');
  return (v < 0 ? '-' : '') + a.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (b ? '.' + b : '');
};
const CUR: Record<string, [string, string]> = {
  SAR: ['ر.س', 'SAR'], USD: ['دولار', 'USD'], EGP: ['ج.م', 'EGP'], AED: ['د.إ', 'AED'], KWD: ['د.ك', 'KWD'], QAR: ['ر.ق', 'QAR'], BHD: ['د.ب', 'BHD'], OMR: ['ر.ع', 'OMR'], EUR: ['يورو', 'EUR'], GBP: ['جنيه إسترليني', 'GBP'],
};
export const curCode = (c?: string | null) => (!c || c === 'US$' || c === '$' ? 'USD' : c);
export const curName = (c?: string | null, lang: Lang = 'ar') => { const k = curCode(c); return CUR[k] ? CUR[k][lang === 'ar' ? 0 : 1] : k; };
export const money = (n: number | string | null | undefined, c?: string | null, lang: Lang = 'ar') => `${num(n)} ${curName(c, lang)}`;

// Arabic counting: 1, 2, 3-10, the rest
export const count = (n: number, [one, two, few, many]: readonly [string, string, string, string]) =>
  n === 1 ? one : n === 2 ? two : `${num(n)} ${n % 100 >= 3 && n % 100 <= 10 ? few : many}`;

// Phone numbers, codes and addresses keep their own direction inside an Arabic line
export const ltr = (s?: string | number | null) => (s === undefined || s === null || s === '' ? '' : `\u2066${s}\u2069`);
export const firstName = (n?: string | null) => String(n || '').trim().split(/\s+/)[0] || '';
export const initial = (n?: string | null) => String(n || '').trim().replace(/^(د\.|أ\.|م\.)\s*/, '')[0] || '·';
// Search that forgives the usual Arabic spellings
export const norm = (s?: string | null) => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064B-\u0652]/g, '').trim();
