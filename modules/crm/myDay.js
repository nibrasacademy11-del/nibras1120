const mongoose = require('mongoose');
const Customer = require('../../models/Customer');
const Inquiry = require('../../models/Inquiry');
const Complaint = require('../../models/Complaint');
const Lecture = require('../../models/Lecture');
const ProfileRequest = require('../../models/ProfileRequest');
const Task = require('../../models/Task');
const TransferReceipt = require('../../models/TransferReceipt');
const P = require('../../lib/permissions');
const R = require('../../lib/receivables');
const { customerAccess } = require('../../lib/customerAccess');
const { dayRange } = require('../../lib/cairoDay');
const { WAITING } = require('./service');

// «شغل النهارده» (24 Dec 2026): one list of the customers an employee should reach today. A customer
// is there once, with every reason: they sent a transfer receipt, they wrote and nobody answered, an instalment is late or near, a
// follow-up is due, or the file is new and nobody has contacted them. Reaching them from the list (or
// from their file) takes them off it.

const DAYS_AHEAD = 3;
const LIMIT = 200;
// what comes first
const WEIGHT = { receipt: 0, waiting: 1, overdue: 2, followup: 3, fresh: 4, soon: 5 };

async function customersOf(req, now) {
    const me = new mongoose.Types.ObjectId(req.user.id);
    const mine = { owner: me, archived: { $ne: true }, status: { $nin: ['merged', 'lost'] } };
    const money = P.scopeFor(req.user.grants, 'customer_financial.view');
    const end = dayRange().to;
    const [waiting, fresh, tasks, ids, receipts] = await Promise.all([
        Customer.find({ ...mine, ...WAITING }).select('_id lastInboundAt').limit(LIMIT).lean(),
        Customer.find({ ...mine, status: { $in: ['lead', 'interested'] }, lastContactAt: null }).select('_id registeredAt').sort({ registeredAt: -1 }).limit(LIMIT).lean(),
        Task.find({ assignee: me, status: 'open', dueAt: { $ne: null, $lt: end } }).select('title kind customer dueAt __v').sort({ dueAt: 1 }).limit(LIMIT).lean(),
        money ? Customer.distinct('_id', mine) : [],
        money ? Customer.distinct('_id', mine).then((x) => TransferReceipt.find({ customer: { $in: x }, status: 'waiting' }).select('customer createdAt').sort({ createdAt: 1 }).limit(LIMIT).lean()) : []
    ]);
    const map = new Map();
    const add = (id, reason) => {
        const k = String(id);
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(reason);
    };
    const paid = new Set();   // sent a transfer receipt: it is looked at before anyone asks them for money
    for (const r of receipts) if (!paid.has(String(r.customer))) { paid.add(String(r.customer)); add(r.customer, { kind: 'receipt', at: r.createdAt }); }
    const wrote = new Set();
    for (const c of waiting) { wrote.add(String(c._id)); add(c._id, { kind: 'waiting', at: c.lastInboundAt }); }
    for (const c of fresh) if (!wrote.has(String(c._id))) add(c._id, { kind: 'fresh', at: c.registeredAt });
    const others = [];
    for (const x of tasks) {
        const task = { id: x._id, __v: x.__v, title: x.title, at: x.dueAt, late: x.dueAt < now };
        if (x.customer) add(x.customer, { kind: 'followup', ...task });
        else others.push(task);
    }
    if (ids.length) {
        const until = new Date(end.getTime() + DAYS_AHEAD * 864e5);
        // a payment waiting for finance counts as paid: the customer did their part
        const rows = (await require('../finance/hubController')._unpaidRows({ customer: { $in: ids } }, now, { countPending: true })).filter((r) => r.late || (r.dueDate && new Date(r.dueDate) < until));
        for (const g of R.groupByCustomer(rows)) {
            if (paid.has(String(g.customerId))) continue;
            if (g.overdue.length) add(g.customerId, { kind: 'overdue', days: g.maxDaysLate, amounts: g.overdue });
            const soon = R.groupByCustomer(g.installments.filter((i) => !i.late))[0];
            if (soon) add(g.customerId, { kind: 'soon', at: soon.nextDue, amounts: soon.owed });
        }
    }
    const files = await Customer.find({ _id: { $in: [...map.keys()] }, status: { $ne: 'merged' } }).select('customerNo nameAr status owner team contact.phone contact.whatsapp').lean();
    // what they sent, for those who are waiting: the program they asked for, or their own words
    const { kindOf } = require('./orders');
    const sent = {};
    for (const i of wrote.size ? await Inquiry.find({ customer: { $in: waiting.map((c) => c._id) } }).select('customer items application programOrService message').sort({ createdAt: -1 }).limit(LIMIT * 3).lean() : []) {
        const k = String(i.customer);
        if (sent[k]) continue;
        const kind = kindOf(i);
        sent[k] = { sent: kind, text: String((kind === 'order' && i.items.map((x) => x.title).filter(Boolean).join('، ')) || (kind !== 'message' && i.programOrService) || (kind === 'message' ? i.message : '') || '').slice(0, 220) };
    }
    const items = files.map((c) => {
        const access = customerAccess({ actor: req.user, grants: req.user.grants, customer: c });
        const reasons = map.get(String(c._id)).sort((a, b) => WEIGHT[a.kind] - WEIGHT[b.kind]);
        for (const r of reasons) if (r.kind === 'waiting') Object.assign(r, sent[String(c._id)] || { sent: '', text: '' });
        return {
            id: c._id, customerNo: c.customerNo, nameAr: c.nameAr, status: c.status, canOpen: access.inFile,
            phone: access.sections.contact ? c.contact?.phone || c.contact?.whatsapp || '' : '',
            reasons
        };
    });
    const oldest = (x) => new Date(x.reasons[0].at || 0).getTime();
    items.sort((a, b) => WEIGHT[a.reasons[0].kind] - WEIGHT[b.reasons[0].kind] || (b.reasons[0].days || 0) - (a.reasons[0].days || 0) || oldest(a) - oldest(b));
    return { items, tasks: others };
}

// The academy's lectures today, for whoever follows all of them
async function lecturesToday() {
    const { from, to } = dayRange();
    const list = await Lecture.find({ status: 'scheduled', startsAt: { $gte: from, $lt: to } }).select('titleAr titleEn startsAt durationMin program zoom.joinUrl').populate('program', 'titleAr titleEn').sort({ startsAt: 1 }).limit(50).lean();
    return list.map((l) => ({ id: l._id, titleAr: l.titleAr, titleEn: l.titleEn, startsAt: l.startsAt, endsAt: new Date(l.startsAt.getTime() + l.durationMin * 6e4), program: l.program ? { id: l.program._id, ar: l.program.titleAr, en: l.program.titleEn } : null, hasLink: !!(l.zoom && l.zoom.joinUrl) }));
}
exports.lecturesToday = lecturesToday;

// GET /my-day
exports.today = async (req, res) => {
    const now = new Date();
    const role = P.normalizeRole(req.user.role);
    const out = { ...(await customersOf(req, now)), target: await require('../hr/targetController').forHome(req.user) };
    if (P.isManagement(req.user.role) || role === 'customer_service') out.lectures = await lecturesToday();
    if (role === 'customer_service') {
        const [webOrders, complaints, dataRequests] = await Promise.all([
            require('./orders').waitingCount(),
            Complaint.countDocuments({ status: { $in: ['open', 'in_progress'] } }),
            ProfileRequest.countDocuments({ status: 'pending' })
        ]);
        out.desk = { webOrders, complaints, dataRequests };
    }
    res.json(out);
};
