const Customer = require('../../models/Customer');
const User = require('../../models/User');
const ReminderLog = require('../../models/ReminderLog');
const F = require('../../models/finance');
const R = require('../../lib/receivables');
const { notify, getSetting } = require('../crm/service');

// Run every hour by the reminder job, in working hours: each unpaid installment gets a reminder a few
// days before its due date, on the day, and on the chosen days after it. The customer is told in the
// portal and by email; the employee responsible is told when it is late. Nothing is sent twice; an
// email that failed is tried again on the next runs, for two more days. Nobody is reminded who paid and
// is waiting for finance to confirm, or whose file is archived.

const MAX_EMAILS = 40;   // per run, so the job stays short; the rest go out the next hour
const MAX_TRIES = 6;
const DAY = 864e5;

// Takes the reminder so no other run sends it: a new one, or one whose email failed before
async function once(key, customer, channel) {
    try {
        await ReminderLog.create({ key, customer, channel });
        return true;
    } catch (err) {
        if (err.code !== 11000) throw err;
        const again = await ReminderLog.updateOne({ key, failed: true, tries: { $lt: MAX_TRIES } }, { $set: { failed: false, at: new Date() }, $inc: { tries: 1 } });
        return again.modifiedCount > 0;
    }
}

async function run(now = new Date()) {
    const out = { installments: 0, portal: 0, emails: 0, owners: 0, errors: 0 };
    const cfg = R.cleanReminderSettings(await getSetting('finance.reminders')) || R.REMINDER_DEFAULTS;
    if (!cfg.enabled) return { ...out, disabled: true };
    if (!R.inWorkingHours(now)) return { ...out, outsideHours: true };
    const rows = (await require('./hubController')._unpaidRows({}, now, { countPending: true })).filter((r) => r.dueDate);
    const failed = new Set((await ReminderLog.find({ channel: 'email', failed: true, tries: { $lt: MAX_TRIES } }).select('key').limit(5000).lean()).map((l) => l.key));
    const due = [];
    for (const r of rows) {
        const stage = R.reminderStage(r.dueDate, now, cfg);
        if (stage) due.push({ ...r, stage });
        else if (failed.size) {
            // its day passed, but the email of yesterday or the day before never went out
            const old = [1, 2].map((d) => R.reminderStage(r.dueDate, new Date(+new Date(now) - d * DAY), cfg)).find((s) => s && failed.has(`inst:${r.chargeId}:${r.no}:${s}:email`));
            if (old) due.push({ ...r, stage: old, emailOnly: true });
        }
    }
    if (!due.length) return out;
    // Someone who paid without naming the charge, and waits for finance, is not reminded either
    const paidNow = new Set((await F.Payment.distinct('customer', { status: 'pending', charge: null })).map(String));
    const customers = await Customer.find({ _id: { $in: [...new Set(due.map((r) => String(r.customerId)))].filter((id) => !paidNow.has(id)) }, archived: { $ne: true }, status: { $ne: 'merged' } }).select('customerNo nameAr user owner contact.email').lean();
    const byId = Object.fromEntries(customers.map((c) => [String(c._id), c]));
    const users = await User.find({ _id: { $in: customers.map((c) => c.user).filter(Boolean) } }).select('email').lean();
    const userEmail = Object.fromEntries(users.map((u) => [String(u._id), u.email]));
    const mail = cfg.email;
    const customerEmails = require('../../lib/customerEmails');

    for (const r of due) {
        const c = byId[String(r.customerId)];
        if (!c) continue;
        out.installments++;
        const key = `inst:${r.chargeId}:${r.no}:${r.stage}`;
        const amount = `${r.remaining.toLocaleString('en-US')} ${r.currency}`;
        const day = new Date(r.dueDate).toISOString().slice(0, 10);
        const late = r.late;
        try {
            if (!r.emailOnly && c.user && await once(`${key}:portal`, c._id, 'portal')) {
                await notify(c.user, {
                    type: 'payment_reminder',
                    titleAr: late ? `قسط متأخر: ${amount}` : `قسط مستحق ${r.stage === 'due' ? 'اليوم' : `يوم ${day}`}: ${amount}`,
                    titleEn: late ? `Overdue installment: ${amount}` : `Installment due ${r.stage === 'due' ? 'today' : `on ${day}`}: ${amount}`,
                    bodyAr: r.description, bodyEn: r.description, link: '/my-payments'
                });
                out.portal++;
            }
            const to = (c.contact && c.contact.email) || (c.user && userEmail[String(c.user)]);
            if (mail && to && out.emails < MAX_EMAILS && await once(`${key}:email`, c._id, 'email')) {
                const sent = await customerEmails.installment(to, { name: c.nameAr, amount, description: r.description, dueDate: r.dueDate, late, daysLate: r.daysLate });
                if (sent.sent || sent.kept) out.emails++;
                else await ReminderLog.updateOne({ key: `${key}:email` }, { $set: { failed: true } });
            }
            if (!r.emailOnly && late && cfg.notifyOwner && (c.owner || r.owner) && await once(`${key}:owner`, c._id, 'owner')) {
                await notify(c.owner || r.owner, {
                    type: 'payment_overdue',
                    titleAr: `قسط متأخر ${r.daysLate} يوم: ${c.customerNo}`, titleEn: `Installment ${r.daysLate} days late: ${c.customerNo}`,
                    bodyAr: `${c.nameAr} · ${amount}`, bodyEn: `${c.nameAr} · ${amount}`, link: `/customers/${c._id}?tab=financial`
                });
                out.owners++;
            }
        } catch (err) {
            out.errors++;
            console.error('Payment reminder failed:', key, err.message);
        }
    }
    return out;
}

module.exports = { run };
