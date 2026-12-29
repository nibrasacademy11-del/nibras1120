const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const Customer = require('../../models/Customer');
const Inquiry = require('../../models/Inquiry');
const TransferReceipt = require('../../models/TransferReceipt');
const User = require('../../models/User');
const P = require('../../lib/permissions');
const storage = require('../../lib/storage');
const audit = require('../../lib/audit');
const { HttpError, paging } = require('../../lib/http');
const { addEvent, bossesOf, notify, tellCustomer } = require('../crm/service');

// Bank transfer receipts from the website. See models/TransferReceipt.js.

const oid = (v) => (v && mongoose.Types.ObjectId.isValid(v) ? new mongoose.Types.ObjectId(String(v)) : null);
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 10 * 1024 * 1024;
const PER_ORDER = 3;       // pictures for one order
const WAITING_EACH = 5;    // pictures of one customer that nobody has looked at yet

// The order page gets a key that opens nothing but sending receipts for that order, for a week
const secret = () => `${process.env.JWT_SECRET}:transfer-receipt`;
exports.tokenFor = (inquiryId) => jwt.sign({ i: String(inquiryId) }, secret(), { expiresIn: '7d' });
function orderOf(token) {
    try { return oid(jwt.verify(String(token || ''), secret()).i); } catch { return null; }
}

function check(file) {
    if (!file) throw new HttpError(400, 'اختر صورة الإيصال. / Choose the receipt.', 'NO_RECEIPT');
    if (file.buffer.length > MAX_BYTES) throw new HttpError(413, 'الملف أكبر من 10 ميجا. / The file is larger than 10 MB.', 'TOO_LARGE');
    if (!TYPES.includes(storage.sniff(file.buffer))) throw new HttpError(400, 'الإيصال لازم يكون صورة أو PDF. / The receipt must be a picture or a PDF.', 'BAD_TYPE');
}

async function save(req, data) {
    check(req.file);
    const crypto = require('crypto');
    const sha256 = crypto.createHash('sha256').update(req.file.buffer).digest('hex');
    // the same picture sent twice is one receipt
    const same = await TransferReceipt.findOne({ 'file.sha256': sha256, status: { $ne: 'rejected' }, ...(data.customer ? { customer: data.customer } : { inquiry: data.inquiry }) });
    if (same) return same;
    const stored = await storage.put(req.file.buffer, { filename: 'transfer-receipt' });
    const r = await TransferReceipt.create({ ...data, amountText: str(req.body.amount, 60), file: { storageKey: stored.key, mimetype: stored.mimetype, size: stored.size, sha256: stored.sha256 } });
    await tell(r).catch((e) => console.error('Receipt notice failed:', e.message));
    return r;
}

// The customer's employee hears about it, and so do the owner and the general manager
async function tell(r) {
    const c = r.customer ? await Customer.findById(r.customer).select('customerNo nameAr owner team').lean() : null;
    if (c) await addEvent({ user: null }, c._id, 'payment', 'Bank transfer receipt received from the website', { section: 'financial' });
    const people = (await User.find({ role: { $in: ['super_admin', 'assistant'] }, status: 'active' }).select('_id').lean()).map((u) => String(u._id));
    const owner = c && c.owner ? String(c.owner) : '';
    const team = c ? await bossesOf({ team: c.team, management: false }) : [];
    for (const id of new Set([...people, ...team, ...(owner ? [owner] : [])])) {
        await notify(id, {
            type: 'transfer_receipt',
            titleAr: `إيصال تحويل من ${c ? c.nameAr : r.name}`.slice(0, 200),
            titleEn: `Transfer receipt from ${c ? c.nameAr : r.name}`.slice(0, 200),
            bodyAr: [r.about, r.amountText].filter(Boolean).join(' · ').slice(0, 500),
            bodyEn: [r.about, r.amountText].filter(Boolean).join(' · ').slice(0, 500),
            link: c && !people.includes(id) ? `/customers/${c._id}?tab=financial` : '/finance?tab=receipts',
            dedupeKey: `receipt:${r._id}:${id}`
        });
    }
}

// POST /api/inquiries/receipt (multipart: file, token, amount): after an order on the checkout page
exports.fromOrder = async (req, res) => {
    const id = orderOf(req.body.token);
    const i = id && await Inquiry.findById(id).select('name phone customer programOrService').lean();
    if (!i) throw new HttpError(403, 'انتهت صلاحية الصفحة. أرسل الإيصال عبر واتساب. / This page has expired. Send the receipt on WhatsApp.', 'EXPIRED');
    if (await TransferReceipt.countDocuments({ inquiry: i._id }) >= PER_ORDER) throw new HttpError(429, 'استلمنا إيصالاتك، وسنراجعها ونتواصل معك. / We have your receipts and will contact you.', 'ENOUGH');
    await save(req, { from: 'checkout', inquiry: i._id, customer: i.customer || null, name: i.name, phone: i.phone, about: String(i.programOrService || '').slice(0, 300) });
    res.status(201).json({ ok: true });
};

const mineView = (r) => ({ id: r._id, at: r.createdAt, status: r.status, amount: r.amountText, reason: r.status === 'rejected' ? r.reason : '' });
const myFiles = (req) => Customer.find({ user: req.user.id, status: { $ne: 'merged' } }).select('_id nameAr contact.phone').lean();

// GET /my/receipts and POST /my/receipts (multipart: file, amount): the signed-in customer
exports.mine = async (req, res) => {
    const files = await myFiles(req);
    const items = await TransferReceipt.find({ customer: { $in: files.map((f) => f._id) } }).sort({ createdAt: -1 }).limit(20).lean();
    res.json({ items: items.map(mineView) });
};
exports.send = async (req, res) => {
    const [c] = await myFiles(req);
    if (!c) throw new HttpError(404, 'حسابك لسه مش مربوط بملف عميل. / Your account has no customer file yet.', 'NO_FILE');
    if (await TransferReceipt.countDocuments({ customer: c._id, status: 'waiting' }) >= WAITING_EACH) throw new HttpError(429, 'استلمنا إيصالاتك، وسنراجعها ونتواصل معك. / We have your receipts and will contact you.', 'ENOUGH');
    const r = await save(req, { from: 'profile', customer: c._id, name: c.nameAr, phone: c.contact?.phone || '' });
    res.status(201).json({ item: mineView(r) });
};

// ---- the staff ----

// The customers whose receipts this person may see: whoever may record a payment for them
async function scoped(req) {
    const scope = P.scopeFor(req.user.grants, 'payments.create');
    if (scope === 'all') return {};
    return { customer: { $in: await Customer.distinct('_id', { $and: [P.scopeFilter(scope, req.user), { status: { $ne: 'merged' } }] }) } };
}
async function load(req) {
    const r = await TransferReceipt.findOne({ $and: [{ _id: oid(req.params.id) }, await scoped(req)] });
    if (!r) throw new HttpError(404, 'Not found.');
    return r;
}
exports._load = load;

// GET /transfer-receipts?state=waiting|recorded|rejected|all&customer=
exports.list = async (req, res) => {
    const { limit, page, skip } = paging(req.query, { defaultLimit: 30, maxLimit: 100 });
    const and = [await scoped(req)];
    if (req.query.customer) and.push({ customer: oid(req.query.customer) });
    const state = TransferReceipt.STATUSES.includes(req.query.state) ? req.query.state : req.query.state === 'all' ? null : 'waiting';
    const filter = { $and: [...and, ...(state ? [{ status: state }] : [])] };
    const [items, total, waiting] = await Promise.all([
        TransferReceipt.find(filter).sort({ createdAt: state === 'waiting' ? 1 : -1 }).skip(skip).limit(limit)
            .populate({ path: 'customer', select: 'customerNo nameAr owner', populate: { path: 'owner', select: 'name' } })
            .populate('decidedBy', 'name').populate('payment', 'receiptNo amount currency status').lean(),
        TransferReceipt.countDocuments(filter),
        TransferReceipt.countDocuments({ $and: [...and, { status: 'waiting' }] })
    ]);
    res.json({
        total, page, limit, waiting,
        items: items.map((r) => ({
            id: r._id, at: r.createdAt, from: r.from, status: r.status, name: r.name, phone: r.phone, about: r.about, amount: r.amountText, reason: r.reason,
            isPdf: r.file.mimetype === 'application/pdf',
            customer: r.customer ? { id: r.customer._id, customerNo: r.customer.customerNo, nameAr: r.customer.nameAr, owner: r.customer.owner ? r.customer.owner.name : null } : null,
            payment: r.payment ? { id: r.payment._id, receiptNo: r.payment.receiptNo } : null,
            decidedBy: r.decidedBy ? r.decidedBy.name : null, decidedAt: r.decidedAt
        }))
    });
};

exports.file = async (req, res) => {
    const r = await load(req);
    const f = await storage.get(r.file.storageKey);
    if (!f) throw new HttpError(404, 'Not found.');
    res.setHeader('Content-Type', f.mimetype);
    res.setHeader('Content-Length', f.size);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', 'inline; filename="transfer-receipt"');
    res.send(f.data);
};

// POST /transfer-receipts/:id/reject { reason }: the customer reads the reason in "My payments"
exports.reject = async (req, res) => {
    const reason = str(req.body.reason, 300);
    if (reason.length < 3) throw new HttpError(400, 'اكتب السبب، العميل هيقراه. / Write the reason: the customer will read it.', 'NO_REASON');
    const found = await load(req);
    const r = await TransferReceipt.findOneAndUpdate({ _id: found._id, status: 'waiting' }, { $set: { status: 'rejected', reason, decidedBy: req.user.id, decidedAt: new Date() } }, { returnDocument: 'after' });
    if (!r) throw new HttpError(409, 'الإيصال ده اتراجع خلاص. / This receipt was already handled.', 'HANDLED');
    if (r.customer) await tellCustomer(r.customer, { type: 'receipt_rejected', titleAr: 'بخصوص إيصال التحويل', titleEn: 'About your transfer receipt', bodyAr: reason, bodyEn: reason, link: '/my-payments' });
    if (r.customer) await addEvent(req, r.customer, 'payment', `Transfer receipt not accepted: ${reason}`, { section: 'financial' });
    await audit.record(req, { action: 'transfer_receipt.rejected', resource: 'payments', resourceId: r._id, summary: r.name, reason });
    res.json({ ok: true });
};

// The payment form was opened from a receipt: check it before the payment is made, close it after
exports.forPayment = async (req, id, customerId) => {
    if (!id) return null;
    const r = await TransferReceipt.findOne({ $and: [{ _id: oid(id), status: 'waiting', customer: customerId }, await scoped(req)] }).select('_id').lean();
    if (!r) throw new HttpError(409, 'الإيصال ده اتراجع خلاص. / This receipt was already handled.', 'HANDLED');
    return r._id;
};
exports.recorded = (id, paymentId, by) => TransferReceipt.updateOne({ _id: id, status: 'waiting' }, { $set: { status: 'recorded', payment: paymentId, decidedBy: by, decidedAt: new Date() } });
exports.waitingCount = () => TransferReceipt.countDocuments({ status: 'waiting' });
exports.MAX_BYTES = MAX_BYTES;
