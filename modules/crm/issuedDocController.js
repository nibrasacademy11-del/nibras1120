// Payment statements and price quotes (8 Dec 2026), for customer service, the general manager and
// the owner. Each is numbered (ST-/QT-), kept exactly as issued, printed from the portal with the
// academy's design, and carries a QR code to a public page that confirms it is genuine.
const mongoose = require('mongoose');
const Customer = require('../../models/Customer');
const Course = require('../../models/Course');
const Enrollment = require('../../models/Enrollment');
const IssuedDocument = require('../../models/IssuedDocument');
const F = require('../../models/finance');
const A = require('../../lib/academy');
const P = require('../../lib/permissions');
const M = require('../../lib/money');
const audit = require('../../lib/audit');
const { nextNumber } = require('../../lib/sequence');
const { customerAccess, partialName, assertThere } = require('../../lib/customerAccess');
const { HttpError, paging } = require('../../lib/http');
const { addEvent, getSetting, notify } = require('./service');

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const oid = (v) => (v && mongoose.Types.ObjectId.isValid(v) ? new mongoose.Types.ObjectId(String(v)) : null);
const site = () => (process.env.SITE_URL || 'https://www.nibras-ac.com').replace(/\/$/, '');
const verifyUrl = (no) => `${site()}/pages/ar/document.html?no=${encodeURIComponent(no)}&k=${A.documentKey(no)}`;
const QUOTE_DAYS = 14;

function sumBy(rows, amount = (r) => r.amount) {
    const out = {};
    for (const r of rows) out[r.currency] = M.round((out[r.currency] || 0) + amount(r), 2);
    return Object.entries(out).filter(([, v]) => v > 0).map(([currency, v]) => ({ currency, amount: v }));
}

async function loadCustomer(req, id, sections = ['contact']) {
    const customer = await Customer.findById(id).select('customerNo nameAr nameEn owner team contact status erasedAt');
    if (!customer) throw new HttpError(404, 'Not found.');
    const access = customerAccess({ actor: req.user, grants: req.user.grants, customer: customer.toObject() });
    if (!access.inFile || sections.some((s) => !access.sections[s])) throw new HttpError(403, 'Forbidden.');
    assertThere(customer);
    return customer;
}

// POST /documents { kind: 'statement', customer, addressedTo?, note? }
//                 { kind: 'quote', customer? | name + phone, programs: [id], discountPercent?, validDays?, note? }
exports.create = async (req, res) => {
    const kind = req.body && req.body.kind;
    if (!['statement', 'quote'].includes(kind)) throw new HttpError(400, 'نوع غير معروف. / Unknown kind.', 'BAD_KIND');
    const doc = { kind, issuedBy: req.user.id, issuedByName: req.user.name, note: str(req.body.note, 1000), addressedTo: str(req.body.addressedTo, 200) };

    if (kind === 'statement') {
        const customer = await loadCustomer(req, req.body.customer, ['contact', 'financial']);
        const payments = await F.Payment.find({ customer: customer._id, status: 'confirmed' })
            .populate('charge', 'description').populate('enrollment', 'programTitleAr').sort({ paidAt: 1 }).lean();
        if (!payments.length) throw new HttpError(400, 'العميل ده مالوش مدفوعات مؤكدة لسه. / This customer has no confirmed payments yet.', 'NO_PAYMENTS');
        const rows = await require('../finance/hubController')._unpaidRows({ customer: customer._id });
        const enrollments = await Enrollment.find({ customer: customer._id, status: { $ne: 'cancelled' } }).select('programTitleAr').lean();
        Object.assign(doc, {
            customer: customer._id,
            name: customer.nameAr,
            nameEn: customer.nameEn || '',
            customerNo: customer.customerNo,
            payments: payments.map((p) => ({
                receiptNo: p.receiptNo, paidAt: p.paidAt, amount: p.amount, refunded: p.refundedAmount || 0, currency: p.currency,
                forWhat: p.charge ? p.charge.description : p.enrollment ? p.enrollment.programTitleAr : ''
            })),
            programs: [...new Set(enrollments.map((e) => e.programTitleAr).filter(Boolean))],
            totals: sumBy(payments, (p) => p.amount - (p.refundedAmount || 0)),
            remaining: sumBy(rows, (r) => r.remaining)
        });
        if (!doc.addressedTo) doc.addressedTo = 'إلى من يهمه الأمر';
    } else {
        let name = str(req.body.name, 160);
        let phone = str(req.body.phone, 40);
        if (req.body.customer) {
            const customer = await loadCustomer(req, req.body.customer, ['contact']);
            doc.customer = customer._id;
            name = name || customer.nameAr;
            phone = phone || customer.contact?.phone || customer.contact?.whatsapp || '';
        }
        if (!name || !phone) throw new HttpError(400, 'اكتب اسم العميل ورقم تليفونه. / Write the customer\'s name and phone.', 'NAME_PHONE');
        const ids = [...new Set((Array.isArray(req.body.programs) ? req.body.programs : []).map(oid).filter(Boolean).map(String))].slice(0, 20);
        if (!ids.length) throw new HttpError(400, 'اختار برنامج واحد على الأقل. / Choose at least one program.', 'NO_PROGRAMS');
        const programs = await Course.find({ _id: { $in: ids } }).select('titleAr titleEn type price pdfPrice discountPercent currency hours duration').lean({ virtuals: true });
        if (programs.length !== ids.length) throw new HttpError(400, 'برنامج مش موجود. / A program was not found.', 'BAD_PROGRAM');
        const discount = Math.min(Math.max(Number(req.body.discountPercent) || 0, 0), 100);
        const days = Math.min(Math.max(parseInt(req.body.validDays, 10) || QUOTE_DAYS, 1), 90);
        const items = ids.map((id) => programs.find((p) => String(p._id) === id)).map((p) => {
            const twoPrices = p.pdfPrice > 0;
            const pdf = twoPrices && Array.isArray(req.body.pdf) && req.body.pdf.map(String).includes(String(p._id));
            const kind = !twoPrices ? ['', ''] : pdf ? [' (شهادة PDF فقط)', ' (PDF certificate only)'] : [' (الشهادة توصيل للمنزل)', ' (certificate delivered)'];
            const list = Math.round(((pdf ? p.pdfPrice : p.price) || 0) * (100 - Math.min(Math.max(p.discountPercent || 0, 0), 90))) / 100;
            return { program: p._id, titleAr: p.titleAr + kind[0], titleEn: p.titleEn ? p.titleEn + kind[1] : '', type: p.type, hours: Number(p.hours) || 0, price: list, currency: p.currency || 'US$' };
        });
        Object.assign(doc, {
            name, phone,
            items,
            discountPercent: discount,
            totals: sumBy(items, (i) => M.round(i.price * (100 - discount) / 100, 2)),
            validUntil: new Date(Date.now() + days * 864e5)
        });
    }

    doc.no = (await nextNumber(kind)).number;
    const saved = await IssuedDocument.create(doc);
    if (saved.customer) {
        const file = await Customer.findById(saved.customer).select('user').lean();
        if (file && file.user) await notify(file.user, { type: kind === 'statement' ? 'document_issued' : 'quote_issued', titleAr: kind === 'statement' ? 'إفادتك المالية جاهزة' : 'وصلك عرض سعر من نبراس', titleEn: kind === 'statement' ? 'Your payment statement is ready' : 'You have a price quote from Nibras', bodyAr: `${saved.no}: نزّلها من «مدفوعاتي» في صفحتك على الموقع`, bodyEn: `${saved.no}: download it from "My payments" on the website`, link: '/my-payments', dedupeKey: `doc:${saved._id}` });
    }
    if (saved.customer) await addEvent(req, saved.customer, 'document', `${kind === 'statement' ? 'Payment statement' : 'Price quote'} ${saved.no} issued`, { section: kind === 'statement' ? 'financial' : 'general' });
    await audit.record(req, { action: `document.${kind}_issued`, resource: 'documents', resourceId: saved._id, summary: `${saved.no} · ${saved.name}` });
    res.status(201).json({ item: saved, verifyUrl: verifyUrl(saved.no) });
};

// GET /documents?kind=&customer=&q=
exports.list = async (req, res) => {
    const { limit, page, skip } = paging(req.query, { defaultLimit: 30, maxLimit: 100 });
    const f = {};
    if (['statement', 'quote'].includes(req.query.kind)) f.kind = req.query.kind;
    if (oid(req.query.customer)) f.customer = oid(req.query.customer);
    const q = str(req.query.q, 60);
    if (q) {
        const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        f.$or = [{ no: rx }, { name: rx }, { phone: rx }, { customerNo: rx }];
    }
    const [items, total] = await Promise.all([
        IssuedDocument.find(f).select('kind no name phone customerNo totals status createdAt issuedByName validUntil customer').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        IssuedDocument.countDocuments(f)
    ]);
    res.json({ items, total, page, limit });
};

// GET /documents/:id — the document to print
exports.get = async (req, res) => {
    const item = await IssuedDocument.findById(req.params.id).lean();
    if (!item) throw new HttpError(404, 'Not found.');
    const profile = { ...A.PROFILE_DEFAULT, ...(await getSetting('academy.profile')) };
    res.json({ item, verifyUrl: verifyUrl(item.no), academy: profile });
};

// POST /documents/:id/cancel { reason } — the check page then says it is no longer valid
exports.cancel = async (req, res) => {
    const reason = str(req.body && req.body.reason, 300);
    if (!reason) throw new HttpError(400, 'اكتب سبب الإلغاء. / Write the reason.', 'NO_REASON');
    const item = await IssuedDocument.findOneAndUpdate(
        { _id: req.params.id, status: 'valid' },
        { $set: { status: 'cancelled', cancelledAt: new Date(), cancelledBy: req.user.id, cancelReason: reason } },
        { new: true }
    );
    if (!item) throw new HttpError(409, 'المستند ده ملغي بالفعل. / Already cancelled.', 'ALREADY');
    await audit.record(req, { action: 'document.cancelled', resource: 'documents', resourceId: item._id, summary: `${item.no}: ${reason}` });
    res.json({ item });
};

// GET /my/documents and /my/documents/:id: the signed-in customer's own statements and quotes. Only the
// data is kept: the page draws the paper, and makes the PDF, when it is opened.
const mineOnly = async (req) => ({ customer: { $in: await Customer.distinct('_id', { user: req.user.id }) }, status: 'valid' });
exports.mine = async (req, res) => {
    const items = await IssuedDocument.find(await mineOnly(req)).select('kind no totals createdAt validUntil').sort({ createdAt: -1 }).limit(50).lean();
    res.json({ items });
};
exports.mineOne = async (req, res) => {
    const item = await IssuedDocument.findOne({ _id: req.params.id, ...(await mineOnly(req)) })
        .select('kind no name nameEn phone customerNo addressedTo note items discountPercent validUntil payments programs totals remaining status createdAt').lean();
    if (!item) throw new HttpError(404, 'المستند ده مش موجود. / This document is not available.');
    res.json({ item, verifyUrl: verifyUrl(item.no), academy: { ...A.PROFILE_DEFAULT, ...(await getSetting('academy.profile')) } });
};

// GET /public/documents/:no?k= — the QR check page. Only what proves the document: never the phone.
exports.verify = async (req, res) => {
    const no = String(req.params.no || '').toUpperCase().slice(0, 30);
    if (String(req.query.k || '') !== A.documentKey(no)) return res.status(404).json({ message: 'Not found.' });
    const d = await IssuedDocument.findOne({ no }).lean();
    if (!d) return res.status(404).json({ message: 'Not found.' });
    const profile = { ...A.PROFILE_DEFAULT, ...(await getSetting('academy.profile')) };
    res.json({
        kind: d.kind,
        no: d.no,
        date: d.createdAt,
        status: d.status,
        expired: d.kind === 'quote' && d.validUntil ? +new Date(d.validUntil) < Date.now() : false,
        validUntil: d.validUntil,
        name: partialName(d.name),
        totals: d.totals,
        remaining: d.kind === 'statement' ? d.remaining : undefined,
        items: d.kind === 'quote' ? d.items.map((i) => ({ titleAr: i.titleAr, titleEn: i.titleEn })) : undefined,
        academy: { nameAr: profile.nameAr, nameEn: profile.nameEn }
    });
};

exports._verifyUrl = verifyUrl;
exports.P = P;
