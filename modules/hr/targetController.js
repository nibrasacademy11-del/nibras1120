const mongoose = require('mongoose');
const Target = require('../../models/Target');
const User = require('../../models/User');
const Team = require('../../models/Team');
const Employee = require('../../models/Employee');
const Enrollment = require('../../models/Enrollment');
const F = require('../../models/finance');
const M = require('../../lib/money');
const P = require('../../lib/permissions');
const audit = require('../../lib/audit');
const { HttpError } = require('../../lib/http');
const { monthKey, addMonths, monthRange } = require('../../lib/cairoDay');

// Monthly targets (24 Dec 2026). What was reached: confirmed payments the employee brought in (less
// what was given back), and the customers who registered in a program with them that month.

const oid = (v) => (v && mongoose.Types.ObjectId.isValid(v) ? new mongoose.Types.ObjectId(String(v)) : null);
const monthOf = (v) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(String(v || '')) ? String(v) : monthKey());

// { <id>: { collected: { SAR: 4000 }, customers: 3 } } for employees (by: 'user') or teams (by: 'team')
async function reached(month, by, ids) {
    const { from, to } = monthRange(month);
    const inMonth = { $gte: from, $lt: to };
    const payBy = by === 'team' ? 'team' : 'collectedBy';
    const enrollBy = by === 'team' ? 'team' : 'owner';
    const [paid, enrolled] = await Promise.all([
        F.Payment.aggregate([
            { $match: { status: 'confirmed', paidAt: inMonth, [payBy]: { $in: ids } } },
            { $group: { _id: { k: `$${payBy}`, c: '$currency' }, v: { $sum: { $subtract: ['$amount', { $ifNull: ['$refundedAmount', 0] }] } } } }
        ]),
        Enrollment.aggregate([
            { $match: { status: { $ne: 'cancelled' }, enrolledAt: inMonth, [enrollBy]: { $in: ids } } },
            { $group: { _id: { k: `$${enrollBy}`, c: '$customer' } } },
            { $group: { _id: '$_id.k', n: { $sum: 1 } } }
        ])
    ]);
    const out = Object.fromEntries(ids.map((id) => [String(id), { collected: {}, customers: 0 }]));
    for (const r of paid) out[String(r._id.k)].collected[r._id.c] = M.round(r.v, 2);
    for (const r of enrolled) out[String(r._id)].customers = r.n;
    return out;
}

const percent = (done, goal) => (goal > 0 ? Math.max(0, Math.round((done / goal) * 100)) : null);
function line(target, got) {
    const amount = target ? target.amount : 0;
    const currency = target ? target.currency : 'SAR';
    const customers = target ? target.customers : 0;
    const collected = got.collected[currency] || 0;
    return {
        amount, currency, customers,
        collected, reachedCustomers: got.customers,
        amountPercent: percent(collected, amount), customersPercent: percent(got.customers, customers),
        // money in other currencies is shown beside it, never added to it
        others: Object.entries(got.collected).filter(([c, v]) => c !== currency && v).map(([c, v]) => ({ currency: c, amount: v }))
    };
}

// The rows of some people and some teams
async function rows(month, { users = [], teams = [] }) {
    const uids = users.map((u) => u._id);
    const tids = teams.map((x) => x._id);
    const [set, byUser, byTeam] = await Promise.all([
        Target.find({ month, $or: [{ user: { $in: uids } }, { team: { $in: tids } }] }).lean(),
        uids.length ? reached(month, 'user', uids) : {},
        tids.length ? reached(month, 'team', tids) : {}
    ]);
    const ofUser = new Map(set.filter((x) => x.user).map((x) => [String(x.user), x]));
    const ofTeam = new Map(set.filter((x) => x.team).map((x) => [String(x.team), x]));
    return {
        teams: teams.map((x) => ({ id: x._id, name: x.nameAr, nameEn: x.nameEn, ...line(ofTeam.get(String(x._id)), byTeam[String(x._id)]) })),
        people: users.map((u) => ({ id: u._id, name: u.name, role: u.role, ...line(ofUser.get(String(u._id)), byUser[String(u._id)]) }))
    };
}

const SELLERS = ['employee', 'team_leader', 'team_manager', 'customer_service'];
async function everyone() {
    const [active, teams] = await Promise.all([
        Employee.find({ status: 'active' }).distinct('user'),
        Team.find({ active: { $ne: false } }).select('nameAr nameEn').sort({ nameAr: 1 }).lean()
    ]);
    const users = await User.find({ _id: { $in: active }, status: { $ne: 'disabled' } }).select('name role').sort({ name: 1 }).lean();
    return { users: users.filter((u) => SELLERS.includes(P.normalizeRole(u.role))), teams };
}

// GET /targets?month=2026-12 (the owner and the general manager)
exports.list = async (req, res) => {
    const month = monthOf(req.query.month);
    res.json({ month, thisMonth: monthKey(), ...(await rows(month, await everyone())) });
};

// PUT /targets { month, user | team, amount, currency, customers }: no numbers means no target
exports.save = async (req, res) => {
    const month = monthOf(req.body.month);
    if (month < monthKey()) throw new HttpError(400, 'الشهر ده خلص، حط الهدف للشهر الحالي أو اللي بعده. / That month is over.', 'MONTH_OVER');
    const user = oid(req.body.user);
    const team = user ? null : oid(req.body.team);
    const who = user ? await User.findById(user).select('name role').lean() : team ? await Team.findById(team).select('nameAr').lean() : null;
    if (!who || (user && !SELLERS.includes(P.normalizeRole(who.role)))) throw new HttpError(400, 'اختر الموظف أو الفريق. / Choose the employee or the team.');
    const n = (v) => (v === '' || v === null || v === undefined ? 0 : Number(v));
    const amount = n(req.body.amount);
    const customers = n(req.body.customers);
    const currency = String(req.body.currency || 'SAR').toUpperCase();
    if (!Number.isFinite(amount) || amount < 0 || amount > 1e10 || !Number.isInteger(customers) || customers < 0 || customers > 100000 || !/^[A-Z]{3}$/.test(currency)) throw new HttpError(400, 'اكتب أرقام صحيحة. / Enter valid numbers.');
    const key = { month, user, team };
    if (!amount && !customers) await Target.deleteOne(key);
    else await Target.findOneAndUpdate(key, { $set: { amount: M.round(amount, 2), currency, customers, setBy: req.user.id } }, { upsert: true, runValidators: true, setDefaultsOnInsert: true });
    await audit.record(req, { action: 'target.saved', resource: 'reviews', resourceId: user || team, summary: `${month} · ${who.name || who.nameAr}: ${amount} ${currency} · ${customers}` });
    const r = await rows(month, user ? { users: [{ _id: user, name: who.name, role: who.role }] } : { teams: [{ _id: team, nameAr: who.nameAr }] });
    res.json({ item: r.people[0] || r.teams[0] });
};

// POST /targets/copy { month }: last month's targets, for whoever has none yet this month
exports.copy = async (req, res) => {
    const month = monthOf(req.body.month);
    if (month < monthKey()) throw new HttpError(400, 'الشهر ده خلص. / That month is over.', 'MONTH_OVER');
    const [last, now] = await Promise.all([Target.find({ month: addMonths(month, -1) }).lean(), Target.find({ month }).select('user team').lean()]);
    const has = new Set(now.map((x) => `${x.user}:${x.team}`));
    const add = last.filter((x) => !has.has(`${x.user}:${x.team}`));
    if (add.length) await Target.insertMany(add.map((x) => ({ month, user: x.user, team: x.team, amount: x.amount, currency: x.currency, customers: x.customers, setBy: req.user.id })));
    if (add.length) await audit.record(req, { action: 'target.copied', resource: 'reviews', summary: `${month}: ${add.length}` });
    res.json({ copied: add.length });
};

// My own target, and for whoever runs teams (a leader, or a manager over several) the teams' with its members (never money without a target:
// a leader sees how far each one is, as they do in the monthly review)
exports.forHome = async (user) => {
    const month = monthKey();
    const mine = await Target.exists({ month, user: oid(user.id) });
    const out = { month, me: null, teams: [], members: [] };
    if (mine) out.me = (await rows(month, { users: [{ _id: oid(user.id), name: user.name, role: user.role }] })).people[0];
    if (['team_leader', 'team_manager'].includes(P.normalizeRole(user.role))) {
        const teams = await Team.find(require('../../lib/teams').runBy(user.id)).select('nameAr nameEn').lean();
        const memberIds = await Employee.find({ team: { $in: teams.map((x) => x._id) }, status: 'active', user: { $ne: user.id } }).distinct('user');
        const set = await Target.find({ month, $or: [{ team: { $in: teams.map((x) => x._id) } }, { user: { $in: memberIds } }] }).lean();
        if (set.length) {
            const withTarget = new Set(set.map((x) => String(x.user || x.team)));
            const users = await User.find({ _id: { $in: memberIds.filter((x) => withTarget.has(String(x))) } }).select('name role').lean();
            const r = await rows(month, { users, teams: teams.filter((x) => withTarget.has(String(x._id))) });
            out.teams = r.teams;
            out.members = r.people;
        }
    }
    return out;
};
exports._rows = rows;
exports._everyone = everyone;
