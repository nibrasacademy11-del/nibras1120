// Fawaterak, the first online payment gateway (28 Dec 2026). The customer pays on Fawaterak's own page,
// so card details never pass through this site. This file only talks to them: it opens an invoice,
// reads one back, and checks that a notice was really signed by them. What is done with the money is
// in modules/pay/.
//
// Settings: FAWATERAK_API_KEY, and FAWATERAK_MODE = test | live. Without both, online payment is off.
// One key does everything: calling them, and signing their notices.

const crypto = require('crypto');

const BASE = { test: 'https://staging.fawaterk.com/api/v2/', live: 'https://app.fawaterk.com/api/v2/' };
const TIMEOUT = 25000;

// Test payments are not real money, so they are only ever recorded in a database on this same
// machine: with the test key and the real database, online payment stays off.
const isLocalDb = () => /^mongodb:\/\/([^@/]*@)?(127\.0\.0\.1|localhost|\[::1\])(:\d+)?([/?]|$)/i.test(String(process.env.MONGO_URI || ''));

function config() {
    const key = String(process.env.FAWATERAK_API_KEY || '').trim();
    const mode = String(process.env.FAWATERAK_MODE || '').trim().toLowerCase();
    if (!key || !BASE[mode]) return null;
    if (mode === 'test' && !isLocalDb()) return null;
    return { key, mode, base: BASE[mode] };
}

class GatewayError extends Error {
    constructor(message, { status = 0, temporary = false } = {}) {
        super(message);
        this.name = 'GatewayError';
        this.status = status;
        this.temporary = temporary;
    }
}

async function call(path, body) {
    const c = config();
    if (!c) throw new GatewayError('Fawaterak is not set up');
    let res;
    let text;
    try {
        res = await fetch(c.base + path, {
            method: body ? 'POST' : 'GET',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${c.key}` },
            body: body ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(TIMEOUT)
        });
        text = await res.text();
    } catch (err) {
        throw new GatewayError(`Fawaterak did not answer: ${err.name === 'TimeoutError' ? 'timeout' : err.message}`, { temporary: true });
    }
    let data = null;
    try { data = JSON.parse(text); } catch { /* an error page */ }
    if (!res.ok || !data || data.status !== 'success') {
        // their message, never our key
        const why = data && data.message ? (typeof data.message === 'string' ? data.message : JSON.stringify(data.message)) : `HTTP ${res.status}`;
        throw new GatewayError(`Fawaterak: ${why.split(c.key).join('***').slice(0, 300)}`, { status: res.status, temporary: res.status >= 500 || res.status === 429 || !data });
    }
    return data.data;
}

// They write the riyal as SR
const currencyOut = (c) => (c === 'SAR' ? 'SR' : c);
const currencyIn = (c) => (String(c || '').trim().toUpperCase() === 'SR' ? 'SAR' : String(c || '').trim().toUpperCase());

// First and last name are both required by them
function names(full) {
    const parts = String(full || '').trim().split(/\s+/).filter(Boolean);
    return { first_name: (parts[0] || 'عميل').slice(0, 60), last_name: (parts.slice(1).join(' ') || '-').slice(0, 100) };
}

// Opens an invoice; answers { url, invoiceId, invoiceKey }
async function createInvoice({ ref, amount, currency, items, customer, dueDate, lang, urls }) {
    const d = await call('createInvoiceLink', {
        cartTotal: amount,
        currency: currencyOut(currency),
        customer: {
            ...names(customer.name),
            ...(customer.email ? { email: customer.email } : {}),
            ...(customer.phone ? { phone: String(customer.phone).replace(/[^\d+]/g, '') } : {})
        },
        cartItems: items.map((i) => ({ name: String(i.title).slice(0, 180), price: i.amount, quantity: 1 })),
        payLoad: { ref },
        due_date: dueDate.toISOString().slice(0, 10),
        lang: lang === 'en' ? 'en' : 'ar',
        sendEmail: false,
        sendSMS: false,
        redirectionUrls: urls
    });
    if (!d || !d.url || !d.invoiceId || !d.invoiceKey) throw new GatewayError('Fawaterak: no invoice in the answer', { temporary: true });
    if (!/^https:\/\/([a-z0-9-]+\.)*fawaterk\.com\//i.test(d.url)) throw new GatewayError('Fawaterak: unexpected address in the answer');
    return { url: d.url, invoiceId: String(d.invoiceId), invoiceKey: String(d.invoiceKey) };
}

// What an invoice really is, asked from them: the only thing a payment is recorded on
async function readInvoice(invoiceId) {
    return parseInvoice(await call(`getInvoiceData/${encodeURIComponent(invoiceId)}`));
}

function parseInvoice(d) {
    let load = d.pay_load;
    if (typeof load === 'string') { try { load = JSON.parse(load); } catch { load = null; } }
    const at = d.paid_at ? new Date(d.paid_at) : null;
    // They price in riyals and take the money in pounds (seen 28 Dec 2026): the commission and what
    // the card was really charged are in that other currency, so each keeps its own.
    const done = (Array.isArray(d.invoice_transactions) ? d.invoice_transactions : []).find((x) => x && /^success/i.test(x.status) && Number(x.transactionAmount) > 0);
    return {
        invoiceId: String(d.invoice_id ?? ''),
        invoiceKey: String(d.invoice_key ?? ''),
        ref: load && typeof load === 'object' ? String(load.ref || '') : '',
        paid: Number(d.paid) === 1 || d.paid === true,
        statusText: String(d.status_text || ''),
        total: Number(d.total),
        totalPaid: d.total_paid === null || d.total_paid === undefined ? null : Number(d.total_paid),
        currency: currencyIn(d.currency),
        paidAt: at && !Number.isNaN(at.getTime()) ? at : null,
        method: String(d.payment_method || '').slice(0, 60),
        fee: Number(d.commission) || 0,
        feeCurrency: currencyIn((d.onecommision && d.onecommision.commission_currency) || (done && done.transactionCurrency) || ''),
        taken: done ? { amount: Number(done.transactionAmount), currency: currencyIn(done.transactionCurrency) } : null,
        providerRef: String(d.provider_reference || '').slice(0, 120)
    };
}

// ---- notices ----

const sign = (text, key) => crypto.createHmac('sha256', key).update(text).digest('hex');
function same(a, b) {
    const x = Buffer.from(String(a || '').toLowerCase());
    const y = Buffer.from(String(b || ''));
    return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// The invoice number a genuine notice is about, or null. The signature does not cover the amount,
// so nothing else in a notice is believed: the invoice itself is read back from them.
function invoiceOfNotice(body) {
    const c = config();
    if (!c || !body || typeof body !== 'object' || !body.hashKey) return null;
    const s = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
    if (s(body.invoice_id)) {
        const text = `InvoiceId=${s(body.invoice_id)}&InvoiceKey=${s(body.invoice_key)}&PaymentMethod=${s(body.payment_method)}`;
        return same(body.hashKey, sign(text, c.key)) ? s(body.invoice_id) : null;
    }
    if (s(body.referenceId)) {   // a Fawry or wallet code that ran out
        const text = `referenceId=${s(body.referenceId)}&PaymentMethod=${s(body.paymentMethod)}`;
        return same(body.hashKey, sign(text, c.key)) ? s(body.transactionId) || null : null;
    }
    return null;
}

module.exports = { config, createInvoice, readInvoice, parseInvoice, invoiceOfNotice, currencyIn, names, isLocalDb, GatewayError, _sign: sign };
