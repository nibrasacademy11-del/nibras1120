const C = require('../../models/commission');
const Team = require('../../models/Team');
const M = require('../../lib/money');
const rules = require('../../lib/commission');
const { teamOf } = require('../../lib/teams');
const { getSetting } = require('../crm/service');
const L = require('../finance/ledger');
const { countedInOldSheets } = require('./settled');

// Creates commission lines when money moves: a confirmed payment earns, a paid refund or a void
// reverses. Called inside the same database transaction as the payment change.

async function rateFor(userId, kind, at, session) {
    const history = await C.CommissionRate.find({ user: userId, kind, effectiveFrom: { $lte: at } }).sort({ effectiveFrom: -1 }).limit(1).session(session || null).lean();
    if (history.length) return history[0].rate;
    const fallback = await getSetting(kind === 'team_leader' ? 'commissions.defaultLeaderRate' : 'commissions.defaultEmployeeRate');
    return Number(fallback) || 0;
}

async function beneficiariesFor(payment, session) {
    if (payment.enrollment) {
        const split = await C.CommissionSplit.findOne({ enrollment: payment.enrollment }).session(session || null).lean();
        if (split && split.beneficiaries.length) return split.beneficiaries.map((b) => ({ user: b.user, share: b.share }));
    }
    return payment.collectedBy ? [{ user: payment.collectedBy, share: 100 }] : [];
}

// What a payment earns and for whom, at the rates in effect on its date
async function linesFor(payment, session) {
    const at = payment.paidAt;
    // Commission is earned in the currency the money was paid in
    const dec = await L.decimals(payment.currency);
    const people = await beneficiariesFor(payment, session);
    const beneficiaries = [];
    for (const p of people) {
        beneficiaries.push({ user: p.user, share: p.share, rate: await rateFor(p.user, 'employee', at, session), team: await teamOf(p.user) });
    }
    // The extra goes to the leader of the team that collected, at the time of the payment
    let leader = null;
    if (payment.team) {
        const team = await Team.findById(payment.team).select('leader').session(session || null).lean();
        if (team && team.leader) leader = { user: team.leader, rate: await rateFor(team.leader, 'team_leader', at, session), team: payment.team };
    }
    return rules.computeLines({ baseAmount: payment.amount, beneficiaries, leader, decimals: dec });
}

const earnedDoc = (l, payment, by) => ({
    ...l, kind: 'earned', payment: payment._id, enrollment: payment.enrollment || null, customer: payment.customer?._id || payment.customer,
    receiptNo: payment.receiptNo, currency: payment.currency, date: payment.paidAt, period: M.periodKey(payment.paidAt), createdBy: by || null
});

async function onPaymentConfirmed(payment, { session, by } = {}) {
    const lines = await linesFor(payment, session);
    if (!lines.length) return [];
    const docs = lines.map((l) => earnedDoc(l, payment, by));
    try {
        return await C.CommissionLine.insertMany(docs, { session, ordered: false });
    } catch (err) {
        if (err.code === 11000 || (err.writeErrors && err.writeErrors.every((e) => e.code === 11000))) return [];
        throw err;
    }
}

const keyOf = (l) => `${l.beneficiary}:${l.role}`;

// The earned lines of a payment with its later corrections added in, one per person and role
async function earnedNow(payment, session) {
    const [earned, fixes] = await Promise.all([
        C.CommissionLine.find({ payment: payment._id, kind: 'earned', status: { $ne: 'cancelled' } }).session(session || null).lean(),
        C.CommissionLine.find({ correctionOf: payment._id, currency: payment.currency, status: { $ne: 'cancelled' } }).session(session || null).lean()
    ]);
    const byKey = new Map(earned.filter((l) => l.currency === payment.currency).map((l) => [keyOf(l), { ...l }]));
    for (const x of fixes) {
        const l = byKey.get(keyOf(x));
        if (l) Object.assign(l, { commissionable: M.round(l.commissionable + x.commissionable, 3), amount: M.round(l.amount + x.amount, 3) });
        else byKey.set(keyOf(x), { ...x });
    }
    return [...byKey.values()].filter((l) => l.amount !== 0);
}

const CORRECTED = 'Payment corrected';

// The payment was corrected by the owner or the general manager. Lines not paid yet are put right
// where they are; a line already paid out (or counted in an approved payroll sheet) is never
// touched: the difference is added as a new line. samePeople: the amount or date changed but not who
// collected, so everyone keeps the share and the rate frozen on their line.
async function onPaymentCorrected(payment, { session, by, samePeople }) {
    const dec = await L.decimals(payment.currency);
    const all = await C.CommissionLine.find({ payment: payment._id, kind: 'earned' }).session(session || null);
    const live = all.filter((l) => l.status !== 'cancelled');
    const fixes = await C.CommissionLine.find({ correctionOf: payment._id, status: { $ne: 'cancelled' } }).session(session || null).lean();
    // Someone whose paid line was taken back by an earlier correction no longer earns from this payment
    const stillEarns = (l) => {
        const net = {};
        for (const x of [l, ...fixes.filter((f) => keyOf(f) === keyOf(l))]) net[x.currency] = M.round((net[x.currency] || 0) + x.amount, 3);
        return Object.values(net).some((v) => v !== 0);
    };
    const wanted = samePeople
        ? live.filter(stillEarns).map((l) => {
            const commissionable = M.round((payment.amount * l.share) / 100, dec);
            return { beneficiary: l.beneficiary, role: l.role, share: l.share, rate: l.rate, team: l.team, commissionable, amount: M.round((commissionable * l.rate) / 100, dec) };
        })
        : await linesFor(payment, session);
    const want = new Map(wanted.map((l) => [keyOf(l), l]));
    const counted = await countedInOldSheets(live, session);
    const settled = (l) => l.status === 'paid' || counted.has(String(l._id));
    const today = new Date();
    const extra = [];
    const difference = (like, currency, commissionable, amount) => {
        if (!amount) return;
        extra.push({
            beneficiary: like.beneficiary, role: like.role, share: like.share, rate: like.rate, team: like.team || null, kind: 'adjustment', correctionOf: payment._id,
            enrollment: payment.enrollment || null, customer: payment.customer?._id || payment.customer, receiptNo: payment.receiptNo, currency, commissionable, amount,
            date: today, period: M.periodKey(today), note: `Correction of ${payment.receiptNo}`, createdBy: by || null
        });
    };

    const keys = new Set([...want.keys(), ...all.map(keyOf), ...fixes.map(keyOf)]);
    for (const key of keys) {
        const target = want.get(key);
        const line = all.find((l) => keyOf(l) === key);
        const own = fixes.filter((x) => keyOf(x) === key);
        if ((line && line.status !== 'cancelled' && settled(line)) || own.length) {
            // What they were given so far, per currency, against what the corrected payment earns
            const given = {};
            for (const x of [...(line && line.status !== 'cancelled' ? [line] : []), ...own]) {
                const g = (given[x.currency] = given[x.currency] || { commissionable: 0, amount: 0 });
                g.commissionable += x.commissionable;
                g.amount += x.amount;
            }
            const like = target || line || own[0];
            for (const currency of new Set([...Object.keys(given), ...(target ? [payment.currency] : [])])) {
                const g = given[currency] || { commissionable: 0, amount: 0 };
                const t = target && currency === payment.currency ? target : { commissionable: 0, amount: 0 };
                difference(like, currency, M.round(t.commissionable - g.commissionable, 3), M.round(t.amount - g.amount, 3));
            }
            continue;
        }
        if (line) {
            // A line somebody cancelled on purpose stays cancelled
            if (line.status === 'cancelled' && line.cancelReason !== CORRECTED) continue;
            line.$locals.correcting = true;
            if (!target) {
                if (line.status === 'cancelled') continue;
                line.status = 'cancelled';
                line.cancelReason = CORRECTED;
            } else {
                if (line.status === 'cancelled') Object.assign(line, { status: 'due', cancelReason: '' });
                Object.assign(line, {
                    share: target.share, rate: target.rate, team: target.team || null, commissionable: target.commissionable, amount: target.amount,
                    currency: payment.currency, date: payment.paidAt, period: M.periodKey(payment.paidAt), enrollment: payment.enrollment || null
                });
            }
            await line.save({ session });
        } else if (target) extra.push(earnedDoc(target, payment, by));
    }
    if (extra.length) await C.CommissionLine.insertMany(extra, { session });
}

// fraction: the part of the payment that was refunded (1 for a void)
async function reverseFor(payment, { kind, refund = null, fraction, date, session, by }) {
    const earned = await earnedNow(payment, session);
    if (!earned.length) return [];
    const dec = await L.decimals(payment.currency);
    const reversals = rules.reverseLines(earned, fraction, dec);
    // A line that was never approved is simply cancelled on a full void instead of being netted
    const docs = reversals.map((l) => ({
        ...l, kind, payment: payment._id, refund: refund ? refund._id : null, enrollment: payment.enrollment || null,
        customer: payment.customer?._id || payment.customer, receiptNo: payment.receiptNo, currency: l.currency || payment.currency,
        date, period: M.periodKey(date), createdBy: by || null,
        note: kind === 'refund' ? `Refund ${refund.refundNo}` : `Void of ${payment.receiptNo}`
    }));
    try {
        return await C.CommissionLine.insertMany(docs, { session, ordered: false });
    } catch (err) {
        if (err.code === 11000 || (err.writeErrors && err.writeErrors.every((e) => e.code === 11000))) return [];
        throw err;
    }
}

const onRefundPaid = (payment, refund, opts) => reverseFor(payment, { ...opts, kind: 'refund', refund, fraction: refund.amount / payment.amount, date: refund.paidAt || new Date() });
const onPaymentVoided = (payment, opts) => reverseFor(payment, { ...opts, kind: 'void', fraction: 1, date: payment.voidedAt || new Date() });

module.exports = { onPaymentConfirmed, onPaymentCorrected, onRefundPaid, onPaymentVoided, rateFor };
