// The academy's calendar (Cairo), whatever the server's own clock is set to
const ZONE = 'Africa/Cairo';
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
const partsFmt = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });

const dayKey = (d = new Date()) => dayFmt.format(new Date(d));       // 2026-12-24
const monthKey = (d = new Date()) => dayKey(d).slice(0, 7);          // 2026-12

// The moment a Cairo day begins
function startOfDay(key) {
    const guess = new Date(`${key}T00:00:00Z`);
    const p = Object.fromEntries(partsFmt.formatToParts(guess).map((x) => [x.type, x.value]));
    const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    return new Date(guess.getTime() - (shown - guess.getTime()));
}
const nextDay = (key) => new Date(Date.parse(`${key}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
const addMonths = (key, n) => { const [y, m] = key.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };

// [from, to): the two ends of a day or of a month
const dayRange = (key = dayKey()) => ({ from: startOfDay(key), to: startOfDay(nextDay(key)) });
const monthRange = (key = monthKey()) => ({ from: startOfDay(`${key}-01`), to: startOfDay(`${addMonths(key, 1)}-01`) });

module.exports = { ZONE, dayKey, monthKey, addMonths, startOfDay, dayRange, monthRange };
