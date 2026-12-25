// Money rules shared by the finance module. Pure functions so they can be unit tested.
//
// Every amount is kept in its own currency, rounded to that currency's decimals (KWD has 3).
// A rate is "base units for one unit of the currency": with SAR as base and 1 USD = 3.75 SAR,
// the USD rate is 3.75. Base amounts are frozen when the transaction is recorded.

const DEFAULT_CURRENCIES = [
    { code: 'SAR', nameAr: 'ريال سعودي', nameEn: 'Saudi Riyal', symbol: 'ر.س', decimals: 2 },
    { code: 'EGP', nameAr: 'جنيه مصري', nameEn: 'Egyptian Pound', symbol: 'ج.م', decimals: 2 },
    { code: 'AED', nameAr: 'درهم إماراتي', nameEn: 'UAE Dirham', symbol: 'د.إ', decimals: 2 },
    { code: 'USD', nameAr: 'دولار أمريكي', nameEn: 'US Dollar', symbol: '$', decimals: 2 },
    { code: 'EUR', nameAr: 'يورو', nameEn: 'Euro', symbol: '€', decimals: 2 },
    { code: 'KWD', nameAr: 'دينار كويتي', nameEn: 'Kuwaiti Dinar', symbol: 'د.ك', decimals: 3 }
];

const decimalsOf = (code, currencies = DEFAULT_CURRENCIES) => {
    const c = currencies.find((x) => x.code === code);
    return c ? c.decimals : 2;
};

// Rounds half away from zero at the currency's precision, avoiding binary float drift (1.005 → 1.01)
function round(amount, decimals = 2) {
    const n = Number(amount);
    if (!Number.isFinite(n)) return 0;
    const f = 10 ** decimals;
    return Math.sign(n) * Math.round((Math.abs(n) * f) + 1e-9) / f;
}

function toBase(amount, rate, baseDecimals = 2) {
    return round(Number(amount) * Number(rate), baseDecimals);
}

// The amount in the main currency when a rate is known, otherwise null. Rates are optional:
// every amount is kept and reported in its own currency.
function baseOf(amount, rate, baseDecimals = 2) {
    if (rate === null || rate === undefined || !Number.isFinite(Number(rate)) || Number(rate) <= 0) return null;
    return toBase(amount, rate, baseDecimals);
}

// Aggregation rows of { _id: { k, c }, amount, n } become one row per key with an amount per currency
function pivotByCurrency(rows) {
    const byKey = new Map();
    for (const r of rows) {
        const k = r._id && typeof r._id === 'object' && 'k' in r._id ? r._id.k : r._id;
        const c = r._id && typeof r._id === 'object' && 'c' in r._id ? r._id.c : r.currency;
        const key = k === null || k === undefined ? '' : String(k);
        const cur = byKey.get(key) || { _id: k === undefined ? null : k, n: 0, amounts: [] };
        cur.n += r.n || 0;
        const a = cur.amounts.find((x) => x.currency === c);
        if (a) a.amount = round(a.amount + (r.amount || 0), 3);
        else cur.amounts.push({ currency: c, amount: round(r.amount || 0, 3) });
        if (r.name !== undefined) cur.name = r.name;
        byKey.set(key, cur);
    }
    return [...byKey.values()].map((x) => ({ ...x, amounts: x.amounts.sort((p, q) => q.amount - p.amount) })).sort((p, q) => q.n - p.n);
}

// Collected, refunded, expenses and commissions per currency, with the net of each currency
function currencyTotals({ collected = [], refunded = [], expenses = [], commissions = [] }) {
    const out = {};
    const add = (list, field) => {
        for (const r of list) {
            const c = r.currency || r._id;
            out[c] = out[c] || { currency: c, collected: 0, refunded: 0, expenses: 0, commissions: 0, net: 0 };
            out[c][field] = round(out[c][field] + (r.amount || 0), 3);
        }
    };
    add(collected, 'collected');
    add(refunded, 'refunded');
    add(expenses, 'expenses');
    add(commissions, 'commissions');
    for (const t of Object.values(out)) t.net = round(t.collected - t.refunded - t.expenses - t.commissions, 3);
    return Object.values(out).sort((a, b) => b.collected - a.collected);
}

function fromBase(baseAmount, rate, decimals = 2) {
    if (!Number(rate)) return 0;
    return round(Number(baseAmount) / Number(rate), decimals);
}

// Converts an amount between two currencies through the base, using the rates of the moment
function convert(amount, fromRate, toRate, toDecimals = 2) {
    return fromBase(Number(amount) * Number(fromRate), toRate, toDecimals);
}

// Normalises currency codes written in the old catalog ("US$") to ISO codes
function normalizeCode(code) {
    const c = String(code || '').trim().toUpperCase();
    if (['US$', '$', 'USD$', 'دولار'].includes(c)) return 'USD';
    if (['ر.س', 'SR', 'ريال'].includes(c)) return 'SAR';
    if (['LE', 'E£', 'ج.م', 'جنيه'].includes(c)) return 'EGP';
    return /^[A-Z]{3}$/.test(c) ? c : '';
}

function isValidAmount(n, decimals = 2) {
    const v = Number(n);
    return Number.isFinite(v) && v > 0 && round(v, decimals) === v && v < 1e10;
}

// The same day some months later. A month without that day gives its last day (31 Jan + 1 = 28 Feb)
function addMonths(date, months) {
    const d = new Date(date);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + months);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return d;
}

// n equal parts, with the rounding remainder on the last one
function equalParts(total, n, decimals = 2) {
    const part = round(total / n, decimals);
    return Array.from({ length: n }, (_, i) => (i === n - 1 ? round(total - part * (n - 1), decimals) : part));
}

// Splits a net amount into installments. Equal parts, unless the first payment was typed: then it
// keeps its amount and the rest is shared equally (one more installment when only one was asked for).
function splitInstallments(total, count, firstDue, everyMonths = 1, decimals = 2, firstAmount = 0) {
    let n = Math.max(1, Math.min(parseInt(count, 10) || 1, 60));
    const first = round(firstAmount || 0, decimals);
    let amounts;
    if (first > 0 && first >= total) amounts = [round(total, decimals)];
    else if (first > 0) {
        n = Math.max(n, 2);
        amounts = [first, ...equalParts(round(total - first, decimals), n - 1, decimals)];
    } else amounts = equalParts(total, n, decimals);
    return amounts.map((amount, i) => ({ no: i + 1, dueDate: addMonths(firstDue, i * everyMonths), amount }));
}

// Fits existing installments to a new net amount (after a discount): the dates stay. A plan of equal
// parts stays equal; a typed first payment is kept and the rest shares what is left.
function fitInstallments(installments, net, decimals = 2) {
    const list = [...(installments || [])].sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate)).map((i) => ({ dueDate: i.dueDate, amount: i.amount }));
    if (!list.length) return splitInstallments(net, 1, new Date(), 1, decimals);
    const tiny = (list.length + 1) / 10 ** decimals;
    const equal = list.every((i) => Math.abs(i.amount - list[0].amount) <= tiny);
    const amounts = equal || list.length === 1 || list[0].amount >= net
        ? equalParts(net, list.length, decimals)
        : [list[0].amount, ...equalParts(round(net - list[0].amount, decimals), list.length - 1, decimals)];
    return list.map((i, k) => ({ no: k + 1, dueDate: i.dueDate, amount: amounts[k] }));
}

// An installment is late from the day after its due date, by Cairo's calendar: on the day itself it is
// due, not late. Due dates are kept as the day at midnight UTC.
const CAIRO_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' });
const daysPastDue = (dueDate, now = new Date()) => Math.round((Date.parse(CAIRO_DAY.format(new Date(now))) - Date.parse(new Date(dueDate).toISOString().slice(0, 10))) / 864e5);
const isPastDue = (dueDate, now = new Date()) => daysPastDue(dueDate, now) > 0;

// Applies what was paid to the installments in due-date order and says what is still owed
function installmentStatus(installments, paid, asOf = new Date(), decimals = 2) {
    let left = round(paid, decimals);
    return [...installments]
        .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
        .map((i) => {
            const covered = round(Math.min(Math.max(left, 0), i.amount), decimals);
            left = round(left - covered, decimals);
            const remaining = round(i.amount - covered, decimals);
            return {
                no: i.no,
                dueDate: i.dueDate,
                amount: i.amount,
                paid: covered,
                remaining,
                status: remaining <= 0 ? 'paid' : covered > 0 ? 'partial' : isPastDue(i.dueDate, asOf) ? 'overdue' : 'due'
            };
        });
}

// Balance of a charge in its own currency. applied: confirmed payments in charge currency,
// refunded: refunds of those payments in charge currency.
function chargeBalance({ net, applied = 0, refunded = 0 }, decimals = 2) {
    const paid = round(applied - refunded, decimals);
    return { net: round(net, decimals), paid, remaining: round(net - paid, decimals), overpaid: paid > net ? round(paid - net, decimals) : 0 };
}

// "2026-11" for a date, the unit of financial period closing
const periodKey = (date) => {
    const d = new Date(date);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

module.exports = {
    baseOf, pivotByCurrency, currencyTotals,
    DEFAULT_CURRENCIES, decimalsOf, round, toBase, fromBase, convert, normalizeCode, isValidAmount,
    splitInstallments, fitInstallments, addMonths, installmentStatus, chargeBalance, periodKey, daysPastDue, isPastDue
};
