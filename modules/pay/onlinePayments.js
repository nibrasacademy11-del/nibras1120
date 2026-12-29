// Online payments (28 Dec 2026): opening an invoice at the gateway, and writing the money down once.
//
// The rule everything here follows: nothing the browser or a notice says is believed. A payment is
// recorded only after the gateway, asked by us, answers that this invoice is paid, with our reference,
// the same currency and no less than the amount. One customer paying once is recorded once, however many
// notices, page refreshes and hourly checks arrive together (the claim below, and the unique "online"
// key on the payment itself).
//
// Recorded means what an employee would have done by hand: the enrollment (the nearest open group, or
// the waiting list), the amount owed, the confirmed payment with its receipt, the account's movement,
// the commission, and the emails.

const crypto = require('crypto');
const OnlinePayment = require('../../models/OnlinePayment');
const Inquiry = require('../../models/Inquiry');
const Customer = require('../../models/Customer');
const Course = require('../../models/Course');
const Enrollment = require('../../models/Enrollment');
const User = require('../../models/User');
const F = require('../../models/finance');
const M = require('../../lib/money');
const P = require('../../lib/permissions');
const fawaterak = require('../../lib/fawaterak');
const audit = require('../../lib/audit');
const { teamOf } = require('../../lib/teams');
const { nextNumber } = require('../../lib/sequence');
const { HttpError } = require('../../lib/http');
const { addEvent, bossesOf, notify } = require('../crm/service');
const L = require('../finance/ledger');
const commissions = require('../commission/engine');

const DAY = 864e5;
const STALE = 5 * 60 * 1000;      // a recording that stopped half way may be taken up again after this
const KEEP_CHECKING = 14 * DAY;   // an unpaid invoice is looked at this long (Fawry codes are paid late)
const TAKEN = ['paid', 'recording', 'review'];   // the money is in
const PROVIDERS = { fawaterak: { nameAr: 'فواتيرك', nameEn: 'Fawaterak', code: 'FWTRK' } };

const systemReq = () => ({ ip: '', get: () => '', user: { id: null, name: 'الدفع الإلكتروني', role: 'system', grants: {}, teamIds: [] } });
const site = () => (process.env.SITE_URL || 'https://www.nibras-ac.com').replace(/\/$/, '');
// What a customer is sent: an address of the academy, which shows what is being paid and opens the gateway
const linkOf = (op) => `${site()}${op.lang === 'en' ? '/en' : ''}/pay/${op.key}`;

// Is online payment on, and is it only a trial?
function options() {
    const c = fawaterak.config();
    // Apple Pay is offered only after Fawaterak has turned it on for the account
    return { on: !!c, test: !!c && c.mode === 'test', applePay: !!c && process.env.FAWATERAK_APPLE_PAY === 'on' };
}

const OFF = () => new HttpError(503, 'الدفع الإلكتروني غير متاح الآن. اختر طريقة أخرى. / Online payment is not available now. Choose another way.', 'ONLINE_OFF');

// ---- opening an invoice ----

const targetOf = ({ purpose, inquiry, customer, charge, items }) => (purpose === 'order' ? { inquiry } : purpose === 'charge' ? { charge } : { customer, 'items.0.course': items[0].course });

// Before anything new is opened, the open invoices for the same thing are asked about: one of them may
// have been paid a moment ago. Answers the one that was, if any.
async function justPaid(filter) {
    const c = fawaterak.config();
    if (!c) throw OFF();
    for (const x of await OnlinePayment.find({ ...filter, mode: c.mode, status: { $in: ['open', 'recording'] } }).sort({ createdAt: -1 }).limit(5)) {
        const now = await settle(x._id).catch(() => x);
        if (TAKEN.includes(now.status)) return now;
    }
    return null;
}

async function start({ purpose, inquiry = null, customer = null, charge = null, items, payer, amount, currency, lang = 'ar', createdBy = null, collector = null, days = 3 }) {
    const c = fawaterak.config();
    if (!c) throw OFF();
    await L.assertActiveCurrency(currency);
    amount = M.round(amount, await L.decimals(currency));
    if (!(amount > 0)) throw new HttpError(400, 'المبلغ غير صالح. / Invalid amount.', 'BAD_AMOUNT');

    // The same thing asked for again gets the invoice that is already open, so nobody holds two
    // invoices for one amount. A link the team sends needs two days left and the same name, phone and
    // email: otherwise a new one takes its place.
    const same = await OnlinePayment.findOne({ purpose, ...targetOf({ purpose, inquiry, customer, charge, items }), mode: c.mode, status: 'open', amount, currency, url: { $ne: '' }, dueAt: { $gt: new Date(Date.now() + 36e5) } }).sort({ createdAt: -1 });
    const fits = same && (!createdBy || (same.createdBy && same.dueAt > Date.now() + 2 * DAY && ['name', 'email', 'phone'].every((k) => (same.payer[k] || '') === (payer[k] || ''))));
    if (fits) return same;

    const op = new OnlinePayment({
        ref: `NB-${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
        key: crypto.randomBytes(20).toString('hex'),
        provider: 'fawaterak', mode: c.mode, purpose, inquiry, customer, charge, items, payer, amount, currency, lang, createdBy, collector,
        dueAt: new Date(Date.now() + days * DAY)
    });
    const back = `${site()}/pages/${lang}/payment.html?p=${op.key}`;
    let invoice;
    try {
        invoice = await fawaterak.createInvoice({
            ref: op.ref, amount, currency, items, customer: payer, dueDate: op.dueAt, lang,
            urls: { successUrl: `${back}&r=ok`, failUrl: `${back}&r=no`, pendingUrl: `${back}&r=wait`, webhookUrl: `${site()}/api/pay/fawaterak/notice_json` }
        });
    } catch (err) {
        console.error('Online payment could not start:', err.message);
        throw new HttpError(502, 'تعذر فتح صفحة الدفع الآن. حاول مرة أخرى أو اختر طريقة أخرى. / The payment page could not open. Try again or choose another way.', 'GATEWAY_DOWN');
    }
    Object.assign(op, invoice);
    await op.save();
    if (same) await OnlinePayment.updateOne({ _id: same._id, status: 'open' }, { $set: { status: 'cancelled' } });
    return op;
}

// An order from the checkout page
async function startOrder(inquiryId, { lang = 'ar' } = {}) {
    const i = await Inquiry.findById(inquiryId).lean();
    if (!i || !(i.items || []).length) throw new HttpError(404, 'الطلب غير موجود. / The order was not found.', 'NO_ORDER');
    // An order is paid once
    const taken = await OnlinePayment.findOne({ purpose: 'order', inquiry: i._id, status: { $in: TAKEN } }) || await justPaid({ purpose: 'order', inquiry: i._id });
    if (taken) return taken;
    const currencies = [...new Set(i.items.map((x) => x.currency))];
    if (currencies.length !== 1 || !(i.total > 0)) throw new HttpError(400, 'الطلب فيه أكثر من عملة. أكمل الدفع مع خدمة العملاء. / The order has more than one currency. Pay with customer service.', 'MIXED_CURRENCY');
    const op = await start({
        purpose: 'order', inquiry: i._id, customer: i.customer || null, lang,
        items: i.items.map((x) => ({ course: x.course, title: x.title, amount: x.finalPrice, certificate: x.certificate || '' })),
        payer: { name: i.name, email: i.email, phone: i.phone, country: i.country },
        amount: i.items.reduce((s, x) => s + x.finalPrice, 0), currency: currencies[0]
    });
    if (i.paymentMethod !== 'online') await Inquiry.updateOne({ _id: i._id }, { $set: { paymentMethod: 'online' } });
    return op;
}

// What is still owed on a charge, and on its next unpaid installment
async function owedOn(charge) {
    const dec = await L.decimals(charge.currency);
    const t = (await L.chargeTotals([charge._id]))[String(charge._id)] || { applied: 0, refunded: 0 };
    const b = M.chargeBalance({ net: charge.status === 'active' ? charge.netAmount : 0, ...t }, dec);
    const next = M.installmentStatus(charge.installments || [], b.paid, new Date(), dec).find((x) => x.remaining > 0);
    return { all: Math.max(b.remaining, 0), next: next ? Math.min(next.remaining, b.remaining) : Math.max(b.remaining, 0), dec };
}

// Who the invoice is for: the customer's file, with their website account's email when the file has none
const payerOf = async (c) => ({ name: c.nameAr, email: await require('../../lib/customerEmails').emailOf(c), phone: c.contact?.phone || c.contact?.whatsapp || '', country: c.country || '' });

// An amount the customer owes: the next installment, all of it, or an amount an employee chose
async function startCharge(charge, customer, { amount, what = 'next', lang = 'ar', createdBy = null, collector = null, days = 7, payer = null } = {}) {
    await justPaid({ purpose: 'charge', charge: charge._id });
    const owed = await owedOn(charge);
    if (!(owed.all > 0)) throw new HttpError(409, 'هذا المبلغ مدفوع بالكامل. / This amount is already paid in full.', 'NOTHING_OWED');
    const value = amount === undefined ? (what === 'all' ? owed.all : owed.next) : M.round(Number(amount), owed.dec);
    if (!M.isValidAmount(value, owed.dec)) throw new HttpError(400, 'المبلغ غير صالح. / Invalid amount.', 'BAD_AMOUNT');
    if (value > owed.all) throw new HttpError(400, `المتبقي ${owed.all} ${charge.currency} فقط. / Only ${owed.all} ${charge.currency} is left.`, 'TOO_MUCH');
    return start({
        purpose: 'charge', charge: charge._id, customer: customer._id, lang, createdBy, collector, days,
        items: [{ title: charge.description, amount: value }], payer: payer || await payerOf(customer), amount: value, currency: charge.currency
    });
}

// A program at the amount agreed with the customer: paying enrolls them
async function startProgram(program, customer, { amount, currency, lang = 'ar', createdBy = null, collector = null, days = 7, payer = null }) {
    const taken = await justPaid({ purpose: 'program', customer: customer._id, 'items.0.course': program._id });
    if (taken) throw new HttpError(409, 'العميل دفع لينك البرنامج ده بالفعل. / The customer has already paid this program’s link.', 'ALREADY_PAID');
    const dec = await L.decimals(currency);
    const value = M.round(Number(amount), dec);
    if (!M.isValidAmount(value, dec)) throw new HttpError(400, 'المبلغ غير صالح. / Invalid amount.', 'BAD_AMOUNT');
    return start({
        purpose: 'program', customer: customer._id, lang, createdBy, collector, days,
        items: [{ course: program._id, title: program.titleAr, amount: value }], payer: payer || await payerOf(customer), amount: value, currency
    });
}

// ---- asking the gateway, and writing the payment down ----

// Why the money cannot be taken as this payment, or ''
function mismatch(op, inv) {
    if (inv.invoiceId !== op.invoiceId || inv.invoiceKey !== op.invoiceKey || inv.ref !== op.ref) return 'the invoice is not ours';
    if (inv.currency !== op.currency) return `currency ${inv.currency} instead of ${op.currency}`;
    if (!(Math.abs(inv.total - op.amount) < 0.005)) return `invoice total ${inv.total} instead of ${op.amount}`;
    if (inv.totalPaid !== null && !(inv.totalPaid >= op.amount - 0.005)) return `paid ${inv.totalPaid} instead of ${op.amount}`;
    return '';
}

// Looks at one try and moves it to where it really is. Safe to call from anywhere, any number of times.
async function settle(id) {
    const op = await OnlinePayment.findById(id);
    if (!op || !op.invoiceId || ['paid', 'review'].includes(op.status)) return op;
    if (op.status === 'recording' && op.claimedAt && Date.now() - op.claimedAt < STALE) return op;
    const c = fawaterak.config();
    if (!c || c.mode !== op.mode) return op;

    const inv = await fawaterak.readInvoice(op.invoiceId);
    const now = new Date();
    if (!inv.paid) {
        const over = op.status === 'open' && op.dueAt < new Date(now - DAY);
        return OnlinePayment.findOneAndUpdate({ _id: op._id, status: op.status }, { $set: { checkedAt: now, ...(over ? { status: 'expired' } : {}) } }, { returnDocument: 'after' }).then((x) => x || OnlinePayment.findById(op._id));
    }

    // Paid. Only one caller goes on from here
    const claimed = await OnlinePayment.findOneAndUpdate(
        { _id: op._id, $or: [{ status: { $in: ['open', 'expired', 'cancelled'] } }, { status: 'recording', claimedAt: { $lt: new Date(now - STALE) } }] },
        { $set: { status: 'recording', claimedAt: now, checkedAt: now, paidAt: inv.paidAt && inv.paidAt <= now ? inv.paidAt : now, paidWith: inv.method, providerRef: inv.providerRef, fee: inv.fee, feeCurrency: inv.feeCurrency, taken: inv.taken || undefined } },
        { returnDocument: 'after' }
    );
    if (!claimed) return OnlinePayment.findById(op._id);

    const problem = mismatch(claimed, inv);
    if (problem) {
        const r = await OnlinePayment.findByIdAndUpdate(op._id, { $set: { status: 'review', attention: 'mismatch', note: problem } }, { returnDocument: 'after' });
        await tellReview(r);
        return r;
    }
    try {
        return await record(claimed);
    } catch (err) {
        // The money arrived and is not written down yet: the next check tries again, and management knows
        require('../../lib/errorLog').logError({ source: 'online-payment', error: err, route: `online payment ${claimed.ref}`, status: 500 });
        const r = await OnlinePayment.findOneAndUpdate({ _id: op._id, status: 'recording' }, { $set: { attention: 'failed', note: String(err.message || err).slice(0, 400) } }, { returnDocument: 'after' });
        if (r) await tellReview(r);
        return r || OnlinePayment.findById(op._id);
    }
}

// The links still open for these are withdrawn. Answers one the customer paid a moment ago, if there is one
async function withdrawOpen(filter) {
    for (const x of await OnlinePayment.find({ $and: [filter, { status: { $in: ['open', 'recording'] } }] })) {
        const now = await settle(x._id).catch(() => x);
        if (TAKEN.includes(now.status)) return now;
    }
    await OnlinePayment.updateMany({ $and: [filter, { status: { $in: ['open', 'expired'] } }] }, { $set: { status: 'cancelled' } });
    return null;
}

async function gatewayAccount(provider, currency) {
    const p = PROVIDERS[provider];
    const code = `${p.code}-${currency}`;
    const found = await F.FinanceAccount.findOne({ code });
    if (found) return found;
    try {
        return await F.FinanceAccount.create({ code, nameAr: `${p.nameAr} (${currency})`, nameEn: `${p.nameEn} (${currency})`, type: 'gateway', currency, details: 'بيتسجّل فيه الدفع الإلكتروني من الموقع لوحده', allowEmployees: false });
    } catch (err) {
        if (err.code === 11000) return F.FinanceAccount.findOne({ code });
        throw err;
    }
}

// The file the money belongs to, followed through merges
async function customerOf(op) {
    let id = op.customer;
    if (!id && op.inquiry) {
        const i = await Inquiry.findById(op.inquiry);
        if (i && !i.customer) await require('../crm/intake').ingestInquiry(i);
        id = i && (await Inquiry.findById(i._id).select('customer').lean()).customer;
    }
    let c = id ? await Customer.findById(id) : null;
    for (let n = 0; c && c.status === 'merged' && c.mergedInto && n < 5; n += 1) c = await Customer.findById(c.mergedInto);
    if (!c) throw new Error('No customer file for this payment');
    return c;
}

async function enrollmentFor(req, customer, item, owner) {
    const open = { customer: customer._id, program: item.course, status: { $in: Enrollment.OPEN_STATUSES } };
    const existing = await Enrollment.findOne(open);
    if (existing) return existing;
    const program = await Course.findById(item.course).select('titleAr titleEn modulesRequired');
    if (!program) return null;   // the program was removed meanwhile: the amount is still recorded
    const cohort = await require('../learning/groups').nearestOpenGroup(program._id);
    try {
        return await require('../learning/enrollmentController').createEnrollment(req, { customer, program, cohort, owner, waiting: !cohort, certificate: item.certificate || '' });
    } catch (err) {
        if (err.code === 'ALREADY_ENROLLED') return Enrollment.findOne(open);
        throw err;
    }
}

// Where one part of the money goes: an amount already owed, or a new one
async function placeFor({ enrollment, charge, currency, amount }) {
    if (charge) {
        if (charge.status !== 'active' || charge.currency !== currency) return { charge: null, enrollment: charge.enrollment, attention: 'unlinked' };
        const { all } = await owedOn(charge);
        return { charge, enrollment: charge.enrollment, attention: amount > all + 0.005 ? (all > 0 ? 'over' : 'twice') : '' };
    }
    if (!enrollment) return { create: true, enrollment: null, attention: '' };
    const charges = await F.Charge.find({ enrollment: enrollment._id, status: 'active' }).sort({ createdAt: 1 });
    if (!charges.length) return { create: true, enrollment: enrollment._id, attention: '' };
    const mine = [];
    for (const c of charges) if (c.currency === currency) mine.push({ c, all: (await owedOn(c)).all });
    if (!mine.length) return { charge: null, enrollment: enrollment._id, attention: 'unlinked' };
    const due = mine.find((x) => x.all >= amount - 0.005) || mine.find((x) => x.all > 0);
    // Everything on this program was paid before: kept as money for the customer, and management decides
    if (!due) return { charge: null, enrollment: enrollment._id, attention: 'twice' };
    return { charge: due.c, enrollment: enrollment._id, attention: amount > due.all + 0.005 ? 'over' : '' };
}

async function record(op) {
    const req = systemReq();
    const customer = await customerOf(op);
    const owner = customer.owner || op.collector || null;
    const account = await gatewayAccount(op.provider, op.currency);

    // A month that finance closed takes nothing new: the payment is dated today then
    let paidAt = op.paidAt || new Date();
    let period;
    try { period = await L.assertOpenPeriod(paidAt); } catch (err) {
        if (err.code !== 'PERIOD_CLOSED') throw err;
        paidAt = new Date();
        period = await L.assertOpenPeriod(paidAt);
    }
    const rate = await L.rateAt(op.currency, paidAt);
    const baseDec = await L.decimals(await L.baseCurrency());

    // Outside the transaction: each of these is found again, not repeated, if this run is tried twice
    const parts = [];
    const charge = op.charge ? await F.Charge.findById(op.charge) : null;
    for (const item of op.items) {
        const enrollment = op.purpose !== 'charge' && item.course ? await enrollmentFor(req, customer, item, owner) : null;
        const place = await placeFor({ enrollment, charge: op.purpose === 'charge' ? charge : null, currency: op.currency, amount: item.amount });
        if (op.purpose === 'charge' && !charge) Object.assign(place, { create: false, charge: null, attention: 'unlinked' });
        parts.push({
            item, ...place,
            receiptNo: (await nextNumber('receipt')).number,
            chargeNo: place.create ? (await nextNumber('charge')).number : null
        });
    }
    const attention = parts.map((p) => p.attention).find(Boolean) || '';
    const team = await teamOf(owner);
    const how = `${PROVIDERS[op.provider].nameEn}${op.paidWith ? ` (${op.paidWith})` : ''}`;

    const payments = await L.inTransaction(async (session) => {
        const out = [];
        for (const [n, part] of parts.entries()) {
            const amount = part.item.amount;
            const baseAmount = M.baseOf(amount, rate, baseDec);
            let c = part.charge || null;
            if (part.create) {
                [c] = await F.Charge.create([{
                    chargeNo: part.chargeNo, customer: customer._id, enrollment: part.enrollment, description: part.item.title,
                    currency: op.currency, listAmount: amount, netAmount: amount, rate, baseNet: baseAmount,
                    installments: M.splitInstallments(amount, 1, paidAt, 1, await L.decimals(op.currency), 0),
                    owner: customer.owner, team: customer.team, createdBy: op.createdBy
                }], { session });
            }
            const [p] = await F.Payment.create([{
                receiptNo: part.receiptNo, customer: customer._id, charge: c ? c._id : null, enrollment: part.enrollment || null,
                account: account._id, method: 'gateway', reference: `${how} #${op.invoiceId}`.slice(0, 120),
                amount, currency: op.currency, rate, baseAmount, chargeAmount: c ? amount : 0, paidAt, period,
                collectedBy: owner, team, recordedBy: null, online: `${op._id}:${n}`,
                status: 'confirmed', confirmedBy: null, confirmedAt: new Date(), note: ''
            }], { session });
            await L.post({ account: account._id, date: paidAt, direction: 'in', amount, currency: op.currency, rate, source: { kind: 'payment', id: p._id, no: p.receiptNo }, description: `Receipt ${p.receiptNo}`, by: null, session });
            await commissions.onPaymentConfirmed(p, { session, by: null });
            out.push(p);
        }
        const done = await OnlinePayment.updateOne({ _id: op._id, status: 'recording' }, { $set: { status: 'paid', customer: customer._id, payments: out.map((p) => p._id), attention, note: '' } }, { session });
        if (done.modifiedCount !== 1) throw new Error('The online payment changed while it was being recorded');
        if (op.inquiry) await Inquiry.updateOne({ _id: op.inquiry }, { $set: { paidOnline: { at: paidAt, amount: op.amount, currency: op.currency }, paymentMethod: 'online' } }, { session });
        return out;
    });

    // The money is safe. What follows may fail without undoing it
    const fresh = await OnlinePayment.findById(op._id);
    try { await after(req, fresh, customer, payments, how); } catch (err) { console.error('After an online payment:', op.ref, err.message); }
    return fresh;
}

const ATTENTION = {
    twice: ['العميل دفع حاجة مدفوعة قبل كده. راجعها: استرداد أو تترحّل لمبلغ تاني.', 'This was already paid before. Refund it, or move it to another amount.'],
    over: ['العميل دفع أكتر من المتبقي عليه. راجعها.', 'The customer paid more than was left. Please check it.'],
    unlinked: ['اتسجلت من غير ربط بمستحق. اربطها من ملف العميل.', 'Recorded without a charge. Link it from the customer’s file.'],
    mismatch: ['المبلغ أو العملة مش مطابقين للطلب، فما اتسجلتش. راجعها على فواتيرك.', 'The amount or currency does not match the order, so it was not recorded. Check it at the gateway.'],
    failed: ['الفلوس وصلت بس تسجيلها في الـ CRM وقف. النظام هيحاول تاني لوحده.', 'The money arrived but recording it failed. The system tries again by itself.']
};

async function managers() {
    return (await User.find({ role: { $in: P.MANAGEMENT_ROLES }, status: 'active' }).select('_id').lean()).map((u) => String(u._id));
}

async function tellReview(op) {
    const [ar, en] = ATTENTION[op.attention] || ATTENTION.failed;
    for (const id of await managers()) {
        await notify(id, { type: 'online_payment_review', titleAr: `دفعة إلكترونية محتاجة مراجعة: ${op.amount} ${op.currency}`, titleEn: `Online payment needs a look: ${op.amount} ${op.currency}`, bodyAr: `${op.payer?.name || ''} · ${ar}`, bodyEn: `${op.payer?.name || ''} · ${en}`, link: '/finance?tab=online&state=attention', dedupeKey: `online-review:${op._id}:${op.attention}:${id}` });
    }
}

async function after(req, op, customer, payments, how) {
    const money = require('../finance/moneyController');
    for (const p of payments) {
        await addEvent(req, customer._id, 'payment', `${p.receiptNo}: ${p.amount} ${p.currency} paid online — ${how}`, { section: 'financial' });
        await audit.record(req, { action: 'payment.recorded_online', resource: 'payments', resourceId: p._id, summary: `${p.receiptNo} ${customer.customerNo} ${p.amount} ${p.currency} · ${op.ref} · ${how} #${op.invoiceId}` });
        await money._emailReceipt(p, op.payer && op.payer.email);
    }
    await require('../learning/autoCertificates').afterPayment(customer._id);
    if (op.attention) await tellReview(op);

    const people = new Set([...(await managers()), ...(await bossesOf({ team: customer.team, management: false })), ...[customer.owner, op.createdBy].filter(Boolean).map(String)]);
    if (!customer.owner) for (const u of await User.find({ role: { $in: ['customer_support', 'customer_service'] }, status: 'active' }).select('_id').lean()) people.add(String(u._id));
    const what = op.items.map((i) => i.title).join('، ').slice(0, 300);
    for (const id of people) {
        await notify(id, {
            type: 'online_payment', titleAr: `دفع إلكتروني: ${customer.nameAr} دفع ${op.amount} ${op.currency}`.slice(0, 200), titleEn: `Paid online: ${customer.nameAr}, ${op.amount} ${op.currency}`.slice(0, 200),
            bodyAr: `${what}${customer.owner ? '' : ' · لسه من غير موظف'}`, bodyEn: `${what}${customer.owner ? '' : ' · no employee yet'}`,
            link: `/customers/${customer._id}?tab=financial`, dedupeKey: `online-paid:${op._id}:${id}`
        });
    }
    if (customer.user) {
        await notify(customer.user, {
            type: 'payment_received', titleAr: `استلمنا دفعتك: ${op.amount} ${op.currency}`, titleEn: `We received your payment: ${op.amount} ${op.currency}`,
            bodyAr: what, bodyEn: what, link: '/my-payments', dedupeKey: `online-paid:${op._id}:${customer.user}`
        });
    }
}

// Every hour: invoices nobody told us about (a notice that got lost, a code paid later at a shop), and
// payments that stopped half way
async function checkOpen({ limit = 150 } = {}) {
    const c = fawaterak.config();
    if (!c) return { checked: 0, paid: 0 };
    const list = await OnlinePayment.find({ mode: c.mode, invoiceId: { $ne: null }, status: { $in: ['open', 'expired', 'cancelled', 'recording'] }, createdAt: { $gte: new Date(Date.now() - KEEP_CHECKING) } })
        .sort({ checkedAt: 1 }).limit(limit).select('_id').lean();
    let paid = 0;
    let failed = 0;
    for (const x of list) {
        try { if ((await settle(x._id)).status === 'paid') paid += 1; } catch (err) {
            failed += 1;
            if (failed >= 5) { console.error('Online payments check stopped:', err.message); break; }   // the gateway is down: next hour
        }
    }
    return { checked: list.length, paid };
}

module.exports = { TAKEN, options, linkOf, payerOf, start, startOrder, startCharge, startProgram, owedOn, settle, withdrawOpen, checkOpen, mismatch, managers, ATTENTION };
