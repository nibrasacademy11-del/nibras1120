const F = require('../../models/finance');
const M = require('../../lib/money');
const audit = require('../../lib/audit');
const { HttpError } = require('../../lib/http');
const { addEvent } = require('../crm/service');
const L = require('./ledger');

// What is still owed on one enrollment's charges, and dropping it when the customer withdraws
// (23 Dec 2026): the amount owed comes down to what was paid, so the installments and reminders stop.

const remainingOn = (enrollmentId) => owing({ enrollment: enrollmentId });

async function owing(filter) {
    const charges = await F.Charge.find({ ...filter, status: 'active' });
    const totals = await L.chargeTotals(charges.map((c) => c._id));
    const out = [];
    for (const charge of charges) {
        const t = totals[String(charge._id)] || { applied: 0, refunded: 0 };
        const b = M.chargeBalance({ net: charge.netAmount, applied: t.applied, refunded: t.refunded }, await L.decimals(charge.currency));
        if (b.remaining > 0) out.push({ charge, paid: b.paid, remaining: b.remaining, currency: charge.currency });
    }
    return out;
}

const text = (rows) => {
    const by = {};
    for (const r of rows) by[r.currency] = M.round((by[r.currency] || 0) + r.remaining, 3);
    return Object.entries(by).map(([c, v]) => `${v} ${c}`).join(' + ');
};

// Checked before the enrollment is saved, so a refusal leaves everything as it was
async function assertCanDrop(rows) {
    const waiting = await F.Payment.exists({ charge: { $in: rows.map((r) => r.charge._id) }, status: 'pending' });
    if (waiting) throw new HttpError(409, 'فيه دفعة مستنية تأكيد المالية على البرنامج ده. أكدها أو ارفضها الأول. / A payment on this program is waiting for finance; confirm or reject it first.', 'PAYMENT_PENDING');
}

async function dropRemaining(req, rows, reason) {
    const baseDec = await L.decimals(await L.baseCurrency());
    for (const { charge, paid, remaining, currency } of rows) {
        const dec = await L.decimals(currency);
        const hasPayments = await F.Payment.exists({ charge: charge._id, status: 'confirmed' });
        await L.inTransaction(async (session) => {
            const c = await F.Charge.findById(charge._id).session(session || null);
            const waiting = c.discount.status === 'pending' ? c.discount.approval : null;
            if (hasPayments) {
                // What was paid stays recorded; the rest is taken off as a discount with its reason
                c.discount = { amount: M.round(c.listAmount - paid, dec), status: 'approved', reason, approval: null };
                c.netAmount = paid;
                c.baseNet = M.baseOf(paid, c.rate, baseDec);
                c.installments = paid > 0 ? M.fitInstallments(c.installments, paid, dec) : [];
            } else {
                if (waiting) c.discount = { amount: 0, status: 'none', reason: '', approval: null };
                c.status = 'cancelled';
                c.cancelReason = reason;
            }
            await c.save({ session });
            if (waiting) await F.Approval.updateOne({ _id: waiting, status: 'pending' }, { $set: { status: 'rejected', decidedBy: req.user.id, decidedAt: new Date(), decisionNote: reason } }, { session });
        });
        await addEvent(req, charge.customer, 'charge', `${charge.chargeNo}: اتشال المتبقي ${remaining} ${currency} — ${reason}`, { section: 'financial' });
        await audit.record(req, { action: 'charge.remaining_dropped', resource: 'customer_financial', resourceId: charge._id, summary: `${charge.chargeNo}: ${remaining} ${currency}`, reason });
    }
}

module.exports = { remainingOn, owing, assertCanDrop, dropRemaining, text };
