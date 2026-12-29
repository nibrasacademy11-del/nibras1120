const mongoose = require('mongoose');
const Inquiry = require('../../models/Inquiry');
const Customer = require('../../models/Customer');
const User = require('../../models/User');
const audit = require('../../lib/audit');
const { HttpError, paging } = require('../../lib/http');
const { notify, addEvent } = require('./service');
const { GONE } = require('../core/accountDeletion');

// What customers send from the website (23 Dec 2026): the registration form, orders from the checkout
// page, and messages. They used to be the last tab of the website settings and an email; an order of
// a customer who is with nobody could be missed. Now they are a list of their own under Customers,
// counted on the home page, and whoever hands them out hears about each one at once.

const oid = (v) => (v && mongoose.Types.ObjectId.isValid(v) ? new mongoose.Types.ObjectId(String(v)) : null);
const STATUSES = ['New', 'In Progress', 'Replied', 'Closed'];
const OPEN = ['New', 'In Progress'];

const IS_FORM = { 'application.nameEn': { $nin: ['', null] } };
const IS_ORDER = { 'items.0': { $exists: true } };
const KINDS = {
    application: IS_FORM,
    order: IS_ORDER,
    message: { $nor: [IS_FORM, IS_ORDER] }
};
const kindOf = (i) => (i.application && i.application.nameEn ? 'application' : (i.items || []).length ? 'order' : 'message');
const KIND_TEXT = { application: { ar: 'استمارة تسجيل', en: 'Registration form' }, order: { ar: 'طلب تسجيل', en: 'Order' }, message: { ar: 'رسالة', en: 'Message' } };

function view(i) {
    const c = i.customer && i.customer.customerNo ? i.customer : null;
    return {
        id: i._id, kind: kindOf(i), at: i.createdAt, status: i.status,
        name: i.name, phone: i.phone, email: i.email, country: i.country,
        program: i.programOrService, subject: i.subject, message: i.message,
        items: (i.items || []).map((x) => ({ course: x.course, title: x.title, amount: x.finalPrice, currency: x.currency, certificate: x.certificate || '' })),
        totals: i.totals || [], paymentMethod: i.paymentMethod || '',
        paidOnline: i.paidOnline && i.paidOnline.at ? { at: i.paidOnline.at, amount: i.paidOnline.amount, currency: i.paidOnline.currency } : null,
        application: i.application && i.application.nameEn ? i.application : null,
        ad: i.ad && i.ad.name ? { name: i.ad.name, platform: i.ad.platform } : null,
        handledBy: i.handledBy ? i.handledBy.name : null, handledAt: i.handledAt,
        customer: c ? { id: c._id, customerNo: c.customerNo, name: c.nameAr, status: c.status, owner: c.owner ? { id: c.owner._id, name: c.owner.name } : null } : null
    };
}

// GET /web-orders?state=open|all|<status>&kind=&q=&unassigned=1
exports.list = async (req, res) => {
    const q = req.query;
    const { limit, page, skip } = paging(q, { defaultLimit: 30, maxLimit: 100 });
    const and = [{ name: { $ne: GONE } }];   // of customers deleted for good
    if (KINDS[q.kind]) and.push(KINDS[q.kind]);
    if (q.q) {
        const { looseRx, digitsOf } = require('../../lib/looseMatch');
        const rx = looseRx(String(q.q).trim().slice(0, 80));
        const digits = digitsOf(String(q.q));
        and.push({ $or: [{ name: rx }, { email: rx }, { programOrService: rx }, { message: rx }, ...(digits.length >= 4 ? [{ phone: new RegExp(digits.replace(/^0+/, '')) }] : [])] });
    }
    if (q.unassigned === '1') {
        const free = await Customer.distinct('_id', { owner: null, status: { $ne: 'merged' } });
        and.push({ $or: [{ customer: null }, { customer: { $in: free } }] });
    }
    const base = { $and: and };
    const filter = STATUSES.includes(q.state) ? { ...base, status: q.state } : q.state === 'all' ? base : { ...base, status: { $in: OPEN } };
    const [items, total, waiting] = await Promise.all([
        Inquiry.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit)
            .populate({ path: 'customer', select: 'customerNo nameAr status owner', populate: { path: 'owner', select: 'name' } })
            .populate('handledBy', 'name').lean(),
        Inquiry.countDocuments(filter),
        Inquiry.countDocuments({ status: 'New' })
    ]);
    res.json({ items: items.map(view), total, page, limit, waiting });
};

// PUT /web-orders/:id { status }
exports.update = async (req, res) => {
    const status = req.body.status;
    if (!STATUSES.includes(status)) throw new HttpError(400, 'اختر الحالة. / Choose the status.');
    const i = await Inquiry.findById(oid(req.params.id));
    if (!i) throw new HttpError(404, 'Not found.');
    if (i.status !== status) {
        const from = i.status;
        i.status = status;
        i.handledBy = req.user.id;
        i.handledAt = new Date();
        await i.save();
        if (i.customer) await addEvent(req, i.customer, 'communication', `Website request: ${from} → ${status}`, { section: 'contact' });
        await audit.record(req, { action: 'web_order.updated', resource: 'customers', resourceId: i.customer || i._id, summary: `${i.name}: ${from} → ${status}` });
    }
    res.json({ item: { id: i._id, status: i.status } });
};

// A request that came in for a customer who is with nobody: the owner, the general manager and
// customer service are told at once. (A customer with an employee: intake.js tells the employee; one
// who came through an employee's link: lib/referral.js.)
exports.announce = async (inquiryId) => {
    const i = await Inquiry.findById(inquiryId).lean();
    if (!i) return 0;
    const c = i.customer ? await Customer.findById(i.customer).select('customerNo nameAr owner team').lean() : null;
    if (c && c.owner) {
        const k = KIND_TEXT[kindOf(i)], staff = await User.findById(c.owner).select('name').lean();
        return require('./service').tell(null, c, {
            type: 'website_order',
            titleAr: `${k.ar} من الموقع: ${i.name}`, titleEn: `${k.en} from the website: ${i.name}`,
            bodyAr: [i.phone, i.programOrService, staff && `مع ${staff.name}`].filter(Boolean).join(' · '), bodyEn: [i.phone, i.programOrService, staff && `with ${staff.name}`].filter(Boolean).join(' · '),
            link: `/customers/${c._id}`, dedupeKey: `order:${i._id}`
        }, { skip: [c.owner] });
    }
    const people = await User.find({ role: { $in: ['super_admin', 'assistant', 'customer_support', 'customer_service'] }, status: 'active' }).select('_id').lean();
    const kind = KIND_TEXT[kindOf(i)];
    const about = [i.phone, i.programOrService].filter(Boolean).join(' · ');
    await Promise.all(people.map((u) => notify(u._id, {
        type: 'website_order',
        titleAr: `${kind.ar} جديدة من الموقع: ${i.name}`.replace('طلب تسجيل جديدة', 'طلب تسجيل جديد').slice(0, 200),
        titleEn: `${kind.en} from the website: ${i.name}`.slice(0, 200),
        bodyAr: `${about} · لسه من غير موظف`.slice(0, 500),
        bodyEn: `${about} · no employee yet`.slice(0, 500),
        link: '/web-orders',
        dedupeKey: `order:${i._id}:${u._id}`
    })));
    return people.length;
};

// Who filled in the registration form or asked for a program on the website, by customer file: the last
// time they did, and the program (the forms tab of the customers page, 29 Dec 2026). A file that was
// merged since counts for the file it went into.
exports.formPeople = async () => {
    const rows = await Inquiry.aggregate([
        { $match: { customer: { $ne: null }, $or: [IS_FORM, IS_ORDER] } },
        { $sort: { createdAt: -1 } },
        { $group: { _id: '$customer', at: { $first: '$createdAt' }, program: { $first: '$programOrService' }, nameEn: { $first: '$application.nameEn' } } }
    ]);
    const merged = new Map((await Customer.find({ _id: { $in: rows.map((r) => r._id) }, mergedInto: { $ne: null } }).select('mergedInto').lean()).map((c) => [String(c._id), String(c.mergedInto)]));
    const people = new Map();
    for (const r of rows) {
        const id = merged.get(String(r._id)) || String(r._id);
        const had = people.get(id);
        if (!had || had.at < r.at) people.set(id, { at: r.at, program: r.program || '', kind: r.nameEn ? 'application' : 'order' });
    }
    return people;
};

exports.waitingCount = () => Inquiry.countDocuments({ status: 'New' });
exports.OPEN = OPEN;
exports.kindOf = kindOf;
