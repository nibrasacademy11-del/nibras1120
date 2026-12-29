const AccessRequest = require('../../models/AccessRequest');
const Customer = require('../../models/Customer');
const CustomerEvent = require('../../models/CustomerEvent');
const Inquiry = require('../../models/Inquiry');
const Notification = require('../../models/Notification');
const SystemSetting = require('../../models/SystemSetting');

// Shared helpers for the CRM controllers

// Adds an entry to the customer's timeline. Never breaks the request that caused it.
async function addEvent(req, customerId, type, summary, { section = 'general', meta } = {}) {
    try {
        await CustomerEvent.create({
            customer: customerId,
            type,
            summary: String(summary || '').slice(0, 500),
            actor: req && req.user ? req.user.id : null,
            actorName: req && req.user ? req.user.name : 'system',
            section,
            meta
        });
    } catch (err) {
        console.error('Timeline write failed:', type, err.message);
    }
}

async function notify(userId, { type, titleAr, titleEn = '', bodyAr = '', bodyEn = '', link = '', dedupeKey }) {
    if (!userId) return;
    try {
        const n = await Notification.create({ user: userId, type, titleAr, titleEn, bodyAr, bodyEn, link, dedupeKey });
        // and to their phone, without anyone waiting for it
        require('../../lib/push').send(n).catch((e) => console.error('Push failed:', type, e.message));
    } catch (err) {
        if (err.code !== 11000) console.error('Notification failed:', type, err.message);
    }
}

// Who follows the work of an employee: the leader of the team, the manager over it, and the owner with
// the general manager. (29 Dec 2026, the owner's request: everyone hears about what is theirs.)
const activeIds = async (roles) => (await require('../../models/User').find({ role: { $in: roles }, status: 'active' }).select('_id').lean()).map((u) => String(u._id));
async function bossesOf({ team = null, management = true, service = false } = {}) {
    const t = team ? await require('../../models/Team').findOne({ _id: team._id || team, active: true }).select('leader manager').lean() : null;
    const up = await activeIds([...(management ? ['super_admin', 'assistant', 'customer_support'] : []), ...(service ? ['customer_service'] : [])]);
    return [...new Set([t && t.leader, t && t.manager, ...up].filter(Boolean).map(String))];
}

// Tells everyone an event concerns, except whoever did it: the employee the record is with (about.owner),
// their team's leader and manager, and the management. `also` adds people, `skip` leaves out those who
// were told in other words. Never breaks the request that caused it.
async function tell(req, about, message, { also = [], skip = [], management = true, service = false, bosses = true } = {}) {
    try {
        const idOf = (v) => (v ? String(v._id || v) : '');
        const a = about || {};
        const team = a.team || (a.owner ? await require('../../lib/teams').teamOf(a.owner._id || a.owner) : null);
        const people = new Set([idOf(a.owner), ...also.map(idOf), ...(bosses ? await bossesOf({ team, management, service }) : [])].filter(Boolean));
        for (const id of [...skip.map(idOf), req && req.user ? String(req.user.id) : '']) people.delete(id);
        const { dedupeKey, ...m } = message;
        const cut = { ...m, titleAr: String(m.titleAr).slice(0, 200), titleEn: String(m.titleEn || '').slice(0, 200), bodyAr: String(m.bodyAr || '').slice(0, 500), bodyEn: String(m.bodyEn || m.bodyAr || '').slice(0, 500) };
        await Promise.all([...people].map((id) => notify(id, { ...cut, dedupeKey: dedupeKey ? `${dedupeKey}:${id}` : undefined })));
        return people.size;
    } catch (err) {
        console.error('Alert to the team failed:', message && message.type, err.message);
        return 0;
    }
}

// The customer's own account, when they have one
async function tellCustomer(customer, message) {
    try {
        const c = customer && customer.user !== undefined ? customer : await Customer.findById(customer && (customer._id || customer)).select('user').lean();
        if (c && c.user) await notify(c.user._id || c.user, message);
    } catch (err) {
        console.error('Alert to the customer failed:', message && message.type, err.message);
    }
}
const byWhom = (req) => (req && req.user && req.user.name ? req.user.name : 'الموقع');

// Someone of the staff reached the customer (a call, a WhatsApp message or an email from the file):
// the last contact moves, and what they had sent from the website counts as answered.
async function contacted(customerId, { at = new Date(), by = null } = {}) {
    await Customer.updateOne({ _id: customerId, $or: [{ lastContactAt: null }, { lastContactAt: { $lt: at } }] }, { $set: { lastContactAt: at } });
    await Inquiry.updateMany({ customer: customerId, status: 'New', createdAt: { $lte: at } }, { $set: { status: 'Replied', handledBy: by, handledAt: at } });
}

// Customers nobody reached for so many days (a new file counts from the day it was opened)
function quietFor(days) {
    const since = new Date(Date.now() - days * 864e5);
    return { $or: [{ lastContactAt: { $lt: since } }, { lastContactAt: null, registeredAt: { $lt: since } }] };
}
// Customers who wrote from the website and nobody has reached since
const WAITING = { lastInboundAt: { $ne: null }, $expr: { $gt: ['$lastInboundAt', { $ifNull: ['$lastContactAt', new Date(0)] }] } };

// Sections of this customer opened to this user by approved, unexpired access requests
async function approvedSections(userId, customerId) {
    const list = await AccessRequest.find({
        requester: userId,
        customer: customerId,
        status: 'approved',
        expiresAt: { $gt: new Date() }
    }).select('sections').lean();
    return [...new Set(list.flatMap((r) => r.sections))];
}

const SETTING_DEFAULTS = {
    'customers.lookupNamePolicy': 'partial',
    // A module goes to the team leader before the admin when the enrollment's team has a leader
    // off: team leaders do not review modules (PLAN-V2); progress comes from the lectures
    'enrollments.teamLeaderReview': false,
    // after a person accepts a team invitation: 'approval' (the owner or HR approves) or 'auto'
    'teams.invitePolicy': 'approval',
    // The academy's main currency: the default in forms and the one exchange rates are written against.
    // Reports never convert: every currency is shown on its own.
    'finance.baseCurrency': 'EGP',
    // Rates used for anyone without a rate of their own (percent)
    'commissions.defaultEmployeeRate': 0,
    'commissions.defaultLeaderRate': 0,
    // The time zone attendance days and hours are counted in
    'attendance.timeZone': 'Africa/Cairo',
    // A member counts as present when Zoom shows them in at least this share of the lecture (percent)
    'lectures.presentPercent': 50,
    // A certificate is issued only when nothing is owed: on any of the customer's charges (customer),
    // on the enrollment's charges (enrollment), or no check (off)
    'certificates.paymentRule': 'customer',
    // Name and contacts printed on receipts, statements and reports
    'academy.profile': require('../../lib/academy').PROFILE_DEFAULT,
    // Automatic payment reminders: days before the due date, days after it, and the channels
    'finance.reminders': require('../../lib/receivables').REMINDER_DEFAULTS,
    // Ready WhatsApp messages in the customer file ({name}, {customerNo}, {owner}, {academy}, {owed}, {portal})
    'crm.whatsappTemplates': require('../../lib/whatsappTemplates').DEFAULT_TEMPLATES
};

async function getSetting(key) {
    const doc = await SystemSetting.findOne({ key }).lean();
    return doc ? doc.value : SETTING_DEFAULTS[key];
}

module.exports = { tell, tellCustomer, bossesOf, byWhom, contacted, quietFor, WAITING, addEvent, notify, approvedSections, getSetting, SETTING_DEFAULTS };
