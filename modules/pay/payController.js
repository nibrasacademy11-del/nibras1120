const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const OnlinePayment = require('../../models/OnlinePayment');
const Customer = require('../../models/Customer');
const Course = require('../../models/Course');
const Enrollment = require('../../models/Enrollment');
const F = require('../../models/finance');
const P = require('../../lib/permissions');
const audit = require('../../lib/audit');
const fawaterak = require('../../lib/fawaterak');
const data = require('../../lib/customerData');
const mail = require('../../lib/mail');
const customerEmails = require('../../lib/customerEmails');
const { customerAccess } = require('../../lib/customerAccess');
const { HttpError, paging } = require('../../lib/http');
const { addEvent } = require('../crm/service');
const online = require('./onlinePayments');

// Online payment, from the three places it starts (the checkout page, the customer's payments page, a
// link an employee sends), the page the customer comes back to, and the gateway's notices.

const oid = (v) => (typeof v === 'string' && mongoose.Types.ObjectId.isValid(v) ? new mongoose.Types.ObjectId(v) : null);
const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const langOf = (v) => (v === 'en' ? 'en' : 'ar');

// The order page gets a key that only opens paying for that order, for a week
const secret = () => `${process.env.JWT_SECRET}:pay-order`;
exports.tokenFor = (inquiryId) => jwt.sign({ i: String(inquiryId) }, secret(), { expiresIn: '7d' });
function orderOf(token) {
    try { return oid(jwt.verify(String(token || ''), secret()).i); } catch { return null; }
}

// ---- open to everyone ----

// GET /api/pay/options
exports.options = async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(online.options());
};

const started = (op) => ({ key: op.key, status: op.status, url: op.status === 'open' ? op.url : '' });

// POST /api/pay/order { token, lang }
exports.order = async (req, res) => {
    const id = orderOf(req.body.token);
    if (!id) throw new HttpError(403, 'انتهت صلاحية الصفحة. أرسل الطلب مرة أخرى. / This page has expired. Send the order again.', 'EXPIRED');
    res.json(started(await online.startOrder(id, { lang: langOf(req.body.lang) })));
};

// GET /api/pay/status/:key: the page the customer comes back to. It asks the gateway, not the browser.
exports.status = async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const key = String(req.params.key || '');
    let op = /^[a-f0-9]{40}$/.test(key) ? await OnlinePayment.findOne({ key }) : null;
    if (!op) throw new HttpError(404, 'رابط الدفع غير صحيح. / This payment link is not valid.', 'NOT_FOUND');
    let unsure = false;
    if (!['paid', 'review'].includes(op.status) && !(op.checkedAt && Date.now() - op.checkedAt < 2500)) {
        try { op = await online.settle(op._id); } catch (err) { unsure = true; console.error('Online payment check failed:', op.ref, err.message); }
    }
    const A = require('../../lib/academy');
    const payments = op.status === 'paid' ? await F.Payment.find({ _id: { $in: op.payments } }).select('receiptNo').lean() : [];
    // A link sent to a customer says whose it is. Whoever it is forwarded to does not get their contacts
    const p = op.createdBy ? op.payer : null;
    const phone = p ? data.toAscii(p.phone).replace(/\D/g, '') : '';
    res.json({
        // paid and still being written down, or being checked: the customer has paid either way
        status: op.status === 'review' ? 'recording' : op.status, unsure,
        purpose: op.purpose, amount: op.amount, currency: op.currency, items: op.items.map((i) => ({ title: i.title, amount: i.amount })),
        paidAt: op.status === 'paid' ? op.paidAt : null,
        receipts: payments.map((p) => ({ no: p.receiptNo, link: `/pages/ar/receipt.html?no=${encodeURIComponent(p.receiptNo)}&k=${A.receiptKey(p.receiptNo)}` })),
        emailed: !!(op.payer && op.payer.email), url: op.status === 'open' ? op.url : '', test: op.mode === 'test',
        dueAt: op.dueAt, applePay: online.options().applePay,
        payer: p ? { name: p.name, phone: phone ? `•••• ${phone.slice(-4)}` : '', email: (p.email || '').replace(/^(.).*(@.+)$/, '$1•••$2') } : null
    });
};

// POST /api/pay/fawaterak/notice_json: Fawaterak says something happened to an invoice. The notice only
// tells us which invoice to ask about.
exports.fawaterakNotice = async (req, res) => {
    const invoiceId = fawaterak.invoiceOfNotice(req.body);
    if (!invoiceId) return res.status(403).json({ message: 'Not signed.' });
    const op = await OnlinePayment.findOne({ provider: 'fawaterak', invoiceId }).select('_id');
    // An invoice made by hand in their dashboard is not ours to record
    if (!op) return res.json({ ok: true, known: false });
    await online.settle(op._id);   // a failure answers 500, so they send it again
    res.json({ ok: true });
};

// ---- the signed-in customer ----

// POST /my/pay { charge, what: 'next' | 'all', lang }
exports.mine = async (req, res) => {
    const files = await Customer.find({ user: req.user.id, status: { $ne: 'merged' } }).select('customerNo nameAr contact country owner status user');
    const charge = await F.Charge.findOne({ _id: oid(req.body.charge), customer: { $in: files.map((f) => f._id) }, status: 'active' });
    if (!charge) throw new HttpError(404, 'Not found.');
    const customer = files.find((f) => String(f._id) === String(charge.customer));
    res.json(started(await online.startCharge(charge, customer, { what: req.body.what === 'all' ? 'all' : 'next', lang: langOf(req.body.lang), days: 3 })));
};

// ---- the staff ----

const isFinanceStaff = (req) => P.scopeFor(req.user.grants, 'payments.update') === 'all';

// contact: whoever asks may see the customer's phone and email
function view(op, contact = true) {
    const c = op.customer && op.customer.customerNo ? op.customer : null;
    return {
        id: op._id, ref: op.ref, purpose: op.purpose, status: op.status, attention: op.resolvedAt ? '' : op.attention, wasAttention: op.attention, note: op.note,
        amount: op.amount, currency: op.currency, items: op.items.map((i) => i.title), test: op.mode === 'test', at: op.createdAt, dueAt: op.dueAt,
        link: op.status === 'open' ? online.linkOf(op) : '', emailed: op.emailed && op.emailed.at ? { to: contact ? op.emailed.to : '', at: op.emailed.at, times: op.emailed.times } : null, invoiceId: op.invoiceId, paidAt: op.paidAt, paidWith: op.paidWith, fee: op.fee, feeCurrency: op.feeCurrency || '', taken: op.taken && op.taken.amount && op.taken.currency !== op.currency ? op.taken : null,
        payer: op.payer ? { name: op.payer.name, phone: contact ? op.payer.phone : '', email: contact ? op.payer.email : '' } : null,
        customer: c ? { id: c._id, customerNo: c.customerNo, name: c.nameAr } : null,
        by: op.createdBy && op.createdBy.name ? op.createdBy.name : null,
        payments: (op.payments || []).filter((p) => p && p.receiptNo).map((p) => ({ id: p._id, receiptNo: p.receiptNo })),
        resolution: op.resolution, resolvedBy: op.resolvedBy && op.resolvedBy.name ? op.resolvedBy.name : null, resolvedAt: op.resolvedAt
    };
}
const POP = [{ path: 'customer', select: 'customerNo nameAr' }, { path: 'createdBy', select: 'name' }, { path: 'resolvedBy', select: 'name' }, { path: 'payments', select: 'receiptNo' }];

const customerFor = (req, id, o) => require('../finance/moneyController')._shared.customerFor(req, id, o);

const seesContact = (req, customer) => customerAccess({ actor: req.user, grants: req.user.grants, customer }).sections.contact;

// Can this person make a link for this customer? Team leaders and above, for the customers they work with
const mayMake = (req, customer) => {
    const access = customerAccess({ actor: req.user, grants: req.user.grants, customer });
    return P.leads(req.user.role) && !customer.erasedAt && access.sections.contact && (access.canEditSection.financial || isFinanceStaff(req));
};

// GET /customers/:id/payment-links: what is open or just happened for one customer, and what a new link
// starts from: their name, phone and email, and what they still owe
exports.links = async (req, res) => {
    const customer = await Customer.findById((await customerFor(req, req.params.id))._id).select('customerNo nameAr contact country owner team status user erasedAt');
    const canMake = mayMake(req, customer);
    const items = await OnlinePayment.find({ customer: customer._id, $or: [{ status: { $in: ['open', 'recording', 'review'] } }, { createdAt: { $gte: new Date(Date.now() - 30 * 864e5) } }] })
        .sort({ createdAt: -1 }).limit(20).populate(POP).lean();
    const owed = [];
    if (canMake) {
        for (const ch of await F.Charge.find({ customer: customer._id, status: 'active' }).sort({ createdAt: 1 })) {
            const o = await online.owedOn(ch);
            if (o.all > 0) owed.push({ id: ch._id, description: ch.description, currency: ch.currency, all: o.all, next: o.next });
        }
    }
    const contact = seesContact(req, customer);
    res.json({ ...online.options(), canMake, items: items.map((x) => view(x, contact)), ...(canMake ? { owed, payer: await online.payerOf(customer) } : {}) });
};

// The name, phone and email written on the link: the customer's own, corrected by whoever makes it
async function payerFrom(body, customer) {
    const own = await online.payerOf(customer);
    const b = body && typeof body === 'object' ? body : {};
    const name = b.name === undefined ? own.name : str(b.name, 120).replace(/\s+/g, ' ');
    const phone = b.phone === undefined ? own.phone : data.toAscii(str(b.phone, 40));
    if (name.length < 2) throw new HttpError(400, 'اكتب اسم العميل. / Write the customer’s name.', 'PAYER_NAME');
    if (phone && !/^\d{8,15}$/.test(phone.replace(/[\s()+-]/g, ''))) throw new HttpError(400, 'رقم الموبايل مش صحيح. اكتبه بكود الدولة. / The mobile number is not valid. Write it with the country code.', 'PAYER_PHONE');
    const typed = b.email === undefined ? own.email : str(b.email, 160);
    const email = data.normalizeEmail(typed);
    if (typed && !email) throw new HttpError(400, 'الإيميل مش صحيح. / The email is not valid.', 'PAYER_EMAIL');
    return { name, phone, email, country: own.country };
}

// The academy's own email with the link. Answers whether it went out
async function emailLink(op) {
    const r = await customerEmails.paymentLink(op.payer.email, { name: op.payer.name, items: op.items.map((i) => i.title), amount: op.amount, currency: op.currency, link: online.linkOf(op), dueAt: op.dueAt });
    if (!mail.delivered(r)) return false;
    await OnlinePayment.updateOne({ _id: op._id }, { $set: { 'emailed.to': op.payer.email, 'emailed.at': new Date() }, $inc: { 'emailed.times': 1 } });
    return true;
}

// POST /payment-links { customer, charge, amount } or { customer, program, amount, currency }, with
// { payer: { name, phone, email }, email: true to send it }
exports.createLink = async (req, res) => {
    if (!online.options().on) throw new HttpError(503, 'الدفع الإلكتروني لسه مش متفعّل. / Online payment is not active yet.', 'ONLINE_OFF');
    const allowed = await customerFor(req, oid(req.body.customer), { edit: true });
    const customer = await Customer.findById(allowed._id).select('customerNo nameAr contact country owner team status user erasedAt');
    if (!mayMake(req, customer)) throw new HttpError(403, 'ليس لديك صلاحية لهذا الإجراء. / You do not have permission for this action.', 'FORBIDDEN');
    const payer = await payerFrom(req.body.payer, customer);
    if (req.body.email === true && !payer.email) throw new HttpError(400, 'اكتب إيميل العميل عشان اللينك يتبعت عليه. / Write the customer’s email to send the link.', 'PAYER_EMAIL');
    const by = { payer, createdBy: req.user.id, collector: isFinanceStaff(req) ? null : req.user.id, lang: langOf(req.body.lang), amount: req.body.amount };
    let op;
    if (req.body.charge) {
        const charge = await F.Charge.findOne({ _id: oid(req.body.charge), customer: customer._id, status: 'active' });
        if (!charge) throw new HttpError(400, 'المستحق غير موجود. / The charge was not found.');
        op = await online.startCharge(charge, customer, by);
    } else {
        const program = await Course.findById(oid(req.body.program)).select('titleAr currency');
        if (!program) throw new HttpError(400, 'اختر البرنامج. / Choose the program.');
        // Already in the program with an amount recorded: the link belongs to that amount
        const inIt = await Enrollment.findOne({ customer: customer._id, program: program._id, status: { $in: Enrollment.OPEN_STATUSES } }).select('_id').lean();
        if (inIt && await F.Charge.exists({ enrollment: inIt._id, status: 'active' })) {
            throw new HttpError(409, 'العميل مسجل في البرنامج ده وعليه مستحق. اعمل اللينك على المستحق نفسه. / The customer is in this program with a charge. Make the link for that charge.', 'HAS_CHARGE');
        }
        op = await online.startProgram(program, customer, { ...by, currency: String(req.body.currency || 'SAR').toUpperCase() });
    }
    // null: it was not asked for. false: asked for, and the email did not go out
    const emailed = req.body.email === true ? await emailLink(op) : null;
    await addEvent(req, customer._id, 'payment', `Online payment link: ${op.amount} ${op.currency}${emailed ? `, emailed to ${payer.email}` : ''}`, { section: 'financial' });
    await audit.record(req, { action: 'payment_link.created', resource: 'payments', resourceId: op._id, summary: `${op.ref} ${customer.customerNo} ${op.amount} ${op.currency}${emailed ? ` · ${payer.email}` : ''}` });
    res.status(201).json({ item: view(await OnlinePayment.findById(op._id).populate(POP).lean()), emailed });
};

// POST /online-payments/:id/email { email }: the email with the link again, or to another address
exports.emailAgain = async (req, res) => {
    const op = await loadFor(req, { edit: true });
    const now = await online.settle(op._id).catch(() => op);
    if (online.TAKEN.includes(now.status)) throw new HttpError(409, 'العميل دفع اللينك ده بالفعل. / The customer has already paid this link.', 'ALREADY_PAID');
    if (now.status !== 'open' || now.dueAt < new Date()) throw new HttpError(409, 'اللينك ده انتهى. اعمل لينك جديد. / This link has ended. Make a new one.', 'LINK_ENDED');
    const email = data.normalizeEmail(req.body.email === undefined ? now.payer.email : str(req.body.email, 160));
    if (!email) throw new HttpError(400, 'الإيميل مش صحيح. / The email is not valid.', 'PAYER_EMAIL');
    if (email !== now.payer.email) { now.payer.email = email; await OnlinePayment.updateOne({ _id: now._id }, { $set: { 'payer.email': email } }); }
    if (!await emailLink(now)) throw new HttpError(502, 'الإيميل ما اتبعتش. جرّب تاني، أو انسخ اللينك وابعته. / The email was not sent. Try again, or copy the link.', 'EMAIL_FAILED');
    if (op.customer) await addEvent(req, op.customer, 'payment', `Online payment link emailed to ${email}: ${op.amount} ${op.currency}`, { section: 'financial' });
    await audit.record(req, { action: 'payment_link.emailed', resource: 'payments', resourceId: op._id, summary: `${op.ref} ${op.amount} ${op.currency} · ${email}` });
    res.json({ item: view(await OnlinePayment.findById(op._id).populate(POP).lean()) });
};

async function loadFor(req, { edit = false } = {}) {
    const op = await OnlinePayment.findById(oid(req.params.id));
    if (!op) throw new HttpError(404, 'Not found.');
    if (!isFinanceStaff(req)) {
        if (!op.customer) throw new HttpError(404, 'Not found.');
        await customerFor(req, op.customer, { edit });
    }
    return op;
}

// POST /online-payments/:id/check: ask the gateway now
exports.check = async (req, res) => {
    const op = await loadFor(req);
    try { await online.settle(op._id); } catch (err) {
        throw new HttpError(502, 'فواتيرك مش بترد دلوقتي. جرّب بعد شوية. / The gateway is not answering now. Try again shortly.', 'GATEWAY_DOWN');
    }
    res.json({ item: view(await OnlinePayment.findById(op._id).populate(POP).lean()) });
};

// POST /online-payments/:id/cancel: the link is not offered any more. If the customer pays it anyway
// (the gateway keeps its page), the money is still recorded.
exports.cancel = async (req, res) => {
    const op = await loadFor(req, { edit: true });
    const now = await online.settle(op._id).catch(() => op);
    if (online.TAKEN.includes(now.status)) throw new HttpError(409, 'العميل دفع اللينك ده بالفعل. / The customer has already paid this link.', 'ALREADY_PAID');
    await OnlinePayment.updateOne({ _id: op._id, status: { $in: ['open', 'expired'] } }, { $set: { status: 'cancelled' } });
    await audit.record(req, { action: 'payment_link.cancelled', resource: 'payments', resourceId: op._id, summary: `${op.ref} ${op.amount} ${op.currency}` });
    res.json({ ok: true });
};

const NEEDS = { attention: { $ne: '' }, resolvedAt: null };

// GET /online-payments?state=attention|paid|open|all. Finance and the management see everything; a team
// leader sees the customers they work with, without what needs a decision from the management.
exports.list = async (req, res) => {
    const { limit, page, skip } = paging(req.query, { defaultLimit: 30, maxLimit: 100 });
    const filter = { ...({ attention: NEEDS, paid: { status: 'paid' }, open: { status: { $in: ['open', 'recording'] } }, all: {} }[req.query.state] || {}) };
    const everything = isFinanceStaff(req);
    if (!everything) {
        const withLinks = await OnlinePayment.distinct('customer', { customer: { $ne: null } });
        filter.customer = { $in: await Customer.find({ $and: [{ _id: { $in: withLinks } }, P.scopeFilter(P.scopeFor(req.user.grants, 'customer_financial.view'), req.user)] }).distinct('_id') };
    }
    const [items, total, attention] = await Promise.all([
        OnlinePayment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate(POP).lean(),
        OnlinePayment.countDocuments(filter),
        everything ? OnlinePayment.countDocuments(NEEDS) : 0
    ]);
    res.json({ ...online.options(), canMake: P.leads(req.user.role), items: items.map((x) => view(x)), total, page, limit, attention });
};

// POST /online-payments/:id/resolve { note }: someone looked at it, and says what was done
exports.resolve = async (req, res) => {
    const note = str(req.body.note);
    if (!note) throw new HttpError(400, 'اكتب عملت فيها إيه. / Write what was done.', 'NOTE_REQUIRED');
    const op = await OnlinePayment.findOneAndUpdate({ _id: oid(req.params.id), ...NEEDS, status: { $ne: 'recording' } }, { $set: { resolvedBy: req.user.id, resolvedAt: new Date(), resolution: note } }, { returnDocument: 'after' });
    if (!op) throw new HttpError(404, 'Not found.');
    await audit.record(req, { action: 'online_payment.resolved', resource: 'payments', resourceId: op._id, summary: `${op.ref} ${op.amount} ${op.currency}`, reason: note });
    res.json({ ok: true });
};
