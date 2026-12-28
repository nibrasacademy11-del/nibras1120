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
    res.json({
        // paid and still being written down, or being checked: the customer has paid either way
        status: op.status === 'review' ? 'recording' : op.status, unsure,
        purpose: op.purpose, amount: op.amount, currency: op.currency, items: op.items.map((i) => ({ title: i.title, amount: i.amount })),
        paidAt: op.status === 'paid' ? op.paidAt : null,
        receipts: payments.map((p) => ({ no: p.receiptNo, link: `/pages/ar/receipt.html?no=${encodeURIComponent(p.receiptNo)}&k=${A.receiptKey(p.receiptNo)}` })),
        emailed: !!(op.payer && op.payer.email), url: op.status === 'open' ? op.url : '', test: op.mode === 'test'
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

function view(op) {
    const c = op.customer && op.customer.customerNo ? op.customer : null;
    return {
        id: op._id, ref: op.ref, purpose: op.purpose, status: op.status, attention: op.resolvedAt ? '' : op.attention, wasAttention: op.attention, note: op.note,
        amount: op.amount, currency: op.currency, items: op.items.map((i) => i.title), test: op.mode === 'test', at: op.createdAt, dueAt: op.dueAt,
        url: op.status === 'open' ? op.url : '', invoiceId: op.invoiceId, paidAt: op.paidAt, paidWith: op.paidWith, fee: op.fee, feeCurrency: op.feeCurrency || '', taken: op.taken && op.taken.amount && op.taken.currency !== op.currency ? op.taken : null,
        payer: op.payer ? { name: op.payer.name, phone: op.payer.phone } : null,
        customer: c ? { id: c._id, customerNo: c.customerNo, name: c.nameAr } : null,
        by: op.createdBy && op.createdBy.name ? op.createdBy.name : null,
        payments: (op.payments || []).filter((p) => p && p.receiptNo).map((p) => ({ id: p._id, receiptNo: p.receiptNo })),
        resolution: op.resolution, resolvedBy: op.resolvedBy && op.resolvedBy.name ? op.resolvedBy.name : null, resolvedAt: op.resolvedAt
    };
}
const POP = [{ path: 'customer', select: 'customerNo nameAr' }, { path: 'createdBy', select: 'name' }, { path: 'resolvedBy', select: 'name' }, { path: 'payments', select: 'receiptNo' }];

const customerFor = (req, id, o) => require('../finance/moneyController')._shared.customerFor(req, id, o);

// GET /customers/:id/payment-links: what is open or just happened for one customer
exports.links = async (req, res) => {
    const customer = await customerFor(req, req.params.id);
    const items = await OnlinePayment.find({ customer: customer._id, $or: [{ status: { $in: ['open', 'recording', 'review'] } }, { createdAt: { $gte: new Date(Date.now() - 30 * 864e5) } }] })
        .sort({ createdAt: -1 }).limit(20).populate(POP).lean();
    res.json({ ...online.options(), items: items.map(view) });
};

// POST /payment-links { customer, charge, amount } or { customer, program, amount, currency }
exports.createLink = async (req, res) => {
    if (!online.options().on) throw new HttpError(503, 'الدفع الإلكتروني لسه مش متفعّل. / Online payment is not active yet.', 'ONLINE_OFF');
    const allowed = await customerFor(req, oid(req.body.customer), { edit: true });
    const customer = await Customer.findById(allowed._id).select('customerNo nameAr contact country owner status user');
    const by = { createdBy: req.user.id, collector: isFinanceStaff(req) ? null : req.user.id, lang: langOf(req.body.lang), amount: req.body.amount };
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
    await addEvent(req, customer._id, 'payment', `Online payment link: ${op.amount} ${op.currency}`, { section: 'financial' });
    await audit.record(req, { action: 'payment_link.created', resource: 'payments', resourceId: op._id, summary: `${op.ref} ${customer.customerNo} ${op.amount} ${op.currency}` });
    res.status(201).json({ item: view(await OnlinePayment.findById(op._id).populate(POP).lean()) });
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

// GET /online-payments?state=attention|paid|open|all
exports.list = async (req, res) => {
    const { limit, page, skip } = paging(req.query, { defaultLimit: 30, maxLimit: 100 });
    const filter = { attention: NEEDS, paid: { status: 'paid' }, open: { status: { $in: ['open', 'recording'] } }, all: {} }[req.query.state] || {};
    const [items, total, attention] = await Promise.all([
        OnlinePayment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate(POP).lean(),
        OnlinePayment.countDocuments(filter),
        OnlinePayment.countDocuments(NEEDS)
    ]);
    res.json({ ...online.options(), items: items.map(view), total, page, limit, attention });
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
