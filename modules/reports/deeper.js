// Analytics added on 24 Dec 2026: money expected by month and how old the late money is, how fast
// employees answer, what customers say of the lectures, where customers come from, and who finished a
// program and suits the next one.
const mongoose = require('mongoose');
const Course = require('../../models/Course');
const Communication = require('../../models/Communication');
const Customer = require('../../models/Customer');
const Enrollment = require('../../models/Enrollment');
const Inquiry = require('../../models/Inquiry');
const LectureRating = require('../../models/LectureRating');
const QuizAttempt = require('../../models/QuizAttempt');
const M = require('../../lib/money');
const { mergeCounts, same } = require('../../lib/countries');
const { nextProgram } = require('../../lib/nextProgram');
const { monthKey, addMonths } = require('../../lib/cairoDay');

const HOUR = 3600e3;
const between = (field, a, b) => ({ [field]: { $gte: a, $lte: b } });

// Unpaid instalments: what should come in each of the coming months, and how old the late money is
const AGES = [['d30', 30], ['d60', 60], ['more', Infinity]];
function receivables(rows, now = new Date(), months = 6) {
    const first = monthKey(now);
    const keys = Array.from({ length: months }, (_, i) => addMonths(first, i));
    const expected = {};
    const late = {};
    const noDate = {};
    const put = (o, k, v) => { o[k] = M.round((o[k] || 0) + v, 2); };
    for (const r of rows) {
        const c = r.currency;
        if (r.late) {
            const age = AGES.find(([, max]) => r.daysLate <= max)[0];
            late[c] = late[c] || Object.fromEntries(AGES.map(([k]) => [k, { amount: 0, customers: new Set() }]));
            late[c][age].amount = M.round(late[c][age].amount + r.remaining, 2);
            late[c][age].customers.add(String(r.customerId));
        } else if (!r.dueDate) put(noDate, c, r.remaining);
        else {
            const k = monthKey(r.dueDate);
            expected[c] = expected[c] || {};
            put(expected[c], keys.includes(k) ? k : 'later', r.remaining);
        }
    }
    return {
        months: keys,
        expected: Object.fromEntries(Object.entries(expected).map(([c, o]) => [c, { byMonth: keys.map((k) => ({ d: k, v: o[k] || 0 })), later: o.later || 0 }])),
        noDate,
        late: Object.fromEntries(Object.entries(late).map(([c, o]) => [c, AGES.map(([k]) => ({ key: k, amount: o[k].amount, customers: o[k].customers.size }))]))
    };
}

const median = (list) => { const s = list.slice().sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// How long a customer who sent something from the website waited for a person to reach them
async function replies(a, b, customerFilter = {}) {
    const filter = { ...between('createdAt', a, b), customer: { $ne: null } };
    if (Object.keys(customerFilter).length) filter.customer = { $in: await Customer.distinct('_id', customerFilter) };
    const list = await Inquiry.find(filter).select('customer createdAt handledBy handledAt status').sort({ createdAt: 1 }).limit(5000).lean();
    if (!list.length) return { sent: 0, waiting: 0, medianHours: null, people: [] };
    const ids = [...new Set(list.map((i) => String(i.customer)))].map((x) => new mongoose.Types.ObjectId(x));
    const [comms, files] = await Promise.all([
        Communication.find({ customer: { $in: ids }, direction: 'outbound', by: { $ne: null }, archived: { $ne: true }, at: { $gte: a } }).select('customer by at').sort({ at: 1 }).lean(),
        Customer.find({ _id: { $in: ids } }).select('owner').lean()
    ]);
    const byCustomer = {};
    for (const c of comms) (byCustomer[String(c.customer)] = byCustomer[String(c.customer)] || []).push(c);
    const ownerOf = Object.fromEntries(files.map((c) => [String(c._id), c.owner ? String(c.owner) : '']));
    const people = {};
    const all = [];
    let waiting = 0;
    const person = (id) => (people[id] = people[id] || { id, hours: [], waiting: 0 });
    for (const i of list) {
        const call = (byCustomer[String(i.customer)] || []).find((c) => c.at >= i.createdAt);
        const byHand = i.handledBy && i.handledAt && i.handledAt >= i.createdAt && i.status !== 'In Progress' ? { by: i.handledBy, at: i.handledAt } : null;
        const first = [call, byHand].filter(Boolean).sort((x, y) => x.at - y.at)[0];
        if (first) {
            const h = (first.at - i.createdAt) / HOUR;
            all.push(h);
            person(String(first.by)).hours.push(h);
        } else {
            waiting += 1;
            const owner = ownerOf[String(i.customer)];
            if (owner) person(owner).waiting += 1;
        }
    }
    const names = Object.fromEntries((await mongoose.model('User').find({ _id: { $in: Object.keys(people) } }).select('name').lean()).map((u) => [String(u._id), u.name]));
    const r1 = (v) => Math.round(v * 10) / 10;
    return {
        sent: list.length, waiting, medianHours: all.length ? r1(median(all)) : null,
        people: Object.values(people).filter((p) => names[p.id]).map((p) => ({ id: p.id, name: names[p.id], answered: p.hours.length, waiting: p.waiting, medianHours: p.hours.length ? r1(median(p.hours)) : null, withinDay: p.hours.length ? Math.round((p.hours.filter((h) => h <= 24).length / p.hours.length) * 100) : null }))
            .sort((x, y) => (x.medianHours ?? Infinity) - (y.medianHours ?? Infinity) || y.waiting - x.waiting)
    };
}

// Lecture ratings (1 to 5) and "test yourself" results, by program
async function quality(a, b, program = null) {
    const match = { ...between('updatedAt', a, b), ...(program ? { program } : {}) };
    const [ratings, all, lowest, quiz] = await Promise.all([
        LectureRating.aggregate([{ $match: match }, { $group: { _id: '$program', avg: { $avg: '$score' }, n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 10 }]),
        LectureRating.aggregate([{ $match: match }, { $group: { _id: null, avg: { $avg: '$score' }, n: { $sum: 1 } } }]),
        LectureRating.aggregate([{ $match: match }, { $group: { _id: '$lecture', avg: { $avg: '$score' }, n: { $sum: 1 } } }, { $match: { avg: { $lt: 4 } } }, { $sort: { avg: 1, n: -1 } }, { $limit: 5 }, { $lookup: { from: 'lectures', localField: '_id', foreignField: '_id', as: 'l' } }]),
        QuizAttempt.aggregate([{ $match: { ...between('createdAt', a, b), ...(program ? { program } : {}) } }, { $group: { _id: '$program', avg: { $avg: '$percent' }, n: { $sum: 1 }, people: { $addToSet: '$customer' } } }, { $sort: { n: -1 } }, { $limit: 10 }])
    ]);
    const titles = Object.fromEntries((await Course.find({ _id: { $in: [...ratings, ...quiz].map((r) => r._id).filter(Boolean) } }).select('titleAr titleEn').lean()).map((c) => [String(c._id), c]));
    const title = (id) => ({ key: titles[String(id)]?.titleAr || '—', en: titles[String(id)]?.titleEn || titles[String(id)]?.titleAr || '—' });
    const r1 = (v) => Math.round(v * 10) / 10;
    return {
        average: all[0] ? { avg: r1(all[0].avg), n: all[0].n } : null,
        ratings: ratings.map((r) => ({ ...title(r._id), avg: r1(r.avg), n: r.n })),
        lowest: lowest.filter((r) => r.l[0]).map((r) => ({ title: r.l[0].titleAr, at: r.l[0].startsAt, avg: r1(r.avg), n: r.n })),
        quizzes: quiz.map((r) => ({ ...title(r._id), avg: Math.round(r.avg), n: r.n, people: r.people.length }))
    };
}

// Where customers live, their nationalities and their jobs, the same thing written differently counted once
async function profile(filter) {
    const count = async (field) => (await Customer.aggregate([{ $match: { ...filter, [field]: { $nin: ['', null] } } }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }, { $limit: 3000 }])).map((r) => ({ key: r._id, n: r.n }));
    const [countries, nationalities, jobs] = await Promise.all([count('country'), count('identity.nationality'), count('contact.job')]);
    const shown = {};
    for (const j of jobs.slice().sort((x, y) => y.n - x.n)) { const k = same(j.key); if (k && !shown[k]) shown[k] = String(j.key).trim(); }
    return {
        countries: mergeCounts(countries).slice(0, 10),
        nationalities: mergeCounts(nationalities).slice(0, 10),
        jobs: mergeCounts(jobs, (v) => shown[same(v)] || '').slice(0, 10)
    };
}

// Customers who finished a program and are in no other now, with the program that suits them next
async function finishers(customerFilter = {}, { limit = 0 } = {}) {
    const [done, busy, programs] = await Promise.all([
        Enrollment.find({ status: 'completed' }).select('customer program programTitleAr programTitleEn completedAt updatedAt').sort({ completedAt: -1 }).limit(5000).lean(),
        Enrollment.distinct('customer', { status: { $in: Enrollment.OPEN_STATUSES } }),
        Course.find({}).select('titleAr titleEn type specialty specialtyKey status').lean()
    ]);
    const open = new Set(busy.map(String));
    const byId = Object.fromEntries(programs.map((p) => [String(p._id), p]));
    const map = new Map();
    for (const e of done) {
        const k = String(e.customer);
        if (open.has(k)) continue;
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(e);
    }
    const files = await Customer.find({ $and: [{ _id: { $in: [...map.keys()] }, archived: { $ne: true }, status: { $nin: ['merged', 'lost'] } }, customerFilter] }).select('customerNo nameAr owner').populate('owner', 'name').lean();
    const out = [];
    for (const c of files) {
        const mine = map.get(String(c._id));
        // the highest program they finished decides the next one
        const steps = ['course', 'diploma', 'master', 'phd'];
        const best = mine.slice().sort((x, y) => steps.indexOf(byId[String(y.program)]?.type) - steps.indexOf(byId[String(x.program)]?.type))[0];
        const next = nextProgram(byId[String(best.program)], programs, mine.map((e) => e.program));
        if (!next) continue;
        out.push({ id: c._id, customerNo: c.customerNo, name: c.nameAr, owner: c.owner ? c.owner.name : null, finished: best.programTitleAr, finishedEn: best.programTitleEn, at: best.completedAt || best.updatedAt, next: { id: next._id, ar: next.titleAr, en: next.titleEn } });
    }
    out.sort((x, y) => new Date(y.at) - new Date(x.at));
    return { total: out.length, items: limit ? out.slice(0, limit) : out };
}

module.exports = { receivables, replies, quality, profile, finishers };
