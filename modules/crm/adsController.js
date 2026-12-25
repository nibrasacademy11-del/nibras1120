const mongoose = require('mongoose');
const AdLink = require('../../models/AdLink');
const Customer = require('../../models/Customer');
const Inquiry = require('../../models/Inquiry');
const F = require('../../models/finance');
const M = require('../../lib/money');
const audit = require('../../lib/audit');
const { newCode } = require('../../lib/adSource');
const { safeTarget } = require('../../lib/referral');
const { HttpError, parseDate } = require('../../lib/http');

// The advertisements (23 Dec 2026): a link for each, what it brought and what a customer cost.
// The owner and the general manager.

const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const oid = (v) => (v && mongoose.Types.ObjectId.isValid(v) ? new mongoose.Types.ObjectId(String(v)) : null);
const siteUrl = () => (process.env.SITE_URL || 'https://www.nibras-ac.com').replace(/\/$/, '');
const byCurrency = (rows) => {
    const out = {};
    for (const r of rows) if (r.amount) out[r.currency] = M.round((out[r.currency] || 0) + r.amount, 3);
    return Object.entries(out).map(([currency, amount]) => ({ currency, amount }));
};

// What came from each advertisement, by link id or (for an address with utm_ marks) by its name
async function results(match = {}) {
    const key = { link: '$ad.link', name: { $cond: [{ $eq: ['$ad.link', null] }, '$ad.name', ''] } };
    const has = { 'ad.name': { $nin: ['', null] }, ...match };
    const [files, requests] = await Promise.all([
        Customer.aggregate([
            { $match: { ...has, status: { $ne: 'merged' } } },
            { $group: { _id: key, platform: { $last: '$ad.platform' }, last: { $max: '$ad.at' }, customers: { $sum: 1 }, won: { $sum: { $cond: [{ $eq: ['$status', 'customer'] }, 1, 0] } }, ids: { $push: '$_id' } } }
        ]),
        Inquiry.aggregate([{ $match: has }, { $group: { _id: key, n: { $sum: 1 } } }])
    ]);
    const keyOf = (id) => (id.link ? String(id.link) : `u:${id.name}`);
    const out = {};
    const row = (id) => (out[keyOf(id)] = out[keyOf(id)] || { link: id.link ? String(id.link) : null, name: id.name, requests: 0, customers: 0, won: 0, paying: 0, collected: [] });
    const owner = new Map();
    for (const f of files) {
        Object.assign(row(f._id), { platform: f.platform, last: f.last, customers: f.customers, won: f.won });
        for (const id of f.ids) owner.set(String(id), keyOf(f._id));
    }
    for (const r of requests) row(r._id).requests = r.n;
    if (owner.size) {
        const paid = await F.Payment.aggregate([
            { $match: { status: 'confirmed', customer: { $in: [...owner.keys()].map(oid) } } },
            { $group: { _id: { customer: '$customer', currency: '$currency' }, amount: { $sum: { $subtract: ['$amount', { $ifNull: ['$refundedAmount', 0] }] } } } }
        ]);
        const payers = {};
        for (const p of paid) {
            const k = owner.get(String(p._id.customer));
            (payers[k] = payers[k] || new Set()).add(String(p._id.customer));
            out[k].collected.push({ currency: p._id.currency, amount: p.amount });
        }
        for (const [k, set] of Object.entries(payers)) { out[k].paying = set.size; out[k].collected = byCurrency(out[k].collected); }
    }
    return out;
}
exports.results = results;

// What a paying customer cost: only when everything was spent in one currency
function costs(spend, r) {
    if (spend.length !== 1) return {};
    const per = (n) => (n ? { currency: spend[0].currency, amount: M.round(spend[0].amount / n, 2) } : null);
    return { perCustomer: per(r.customers), perPaying: per(r.paying) };
}

exports.list = async (req, res) => {
    const [links, found] = await Promise.all([AdLink.find({}).sort({ active: -1, createdAt: -1 }).limit(500).lean(), results()]);
    const none = { requests: 0, customers: 0, won: 0, paying: 0, collected: [] };
    const items = links.map((a) => {
        const r = found[String(a._id)] || none;
        delete found[String(a._id)];
        const spend = byCurrency(a.spend || []);
        return {
            id: a._id, code: a.code, url: `${siteUrl()}/a/${a.code}`, name: a.name, platform: a.platform, target: a.target, active: a.active,
            visits: a.visits, createdAt: a.createdAt, spend, entries: (a.spend || []).map((s) => ({ id: s._id, amount: s.amount, currency: s.currency, date: s.date, note: s.note })),
            requests: r.requests, customers: r.customers, won: r.won, paying: r.paying, collected: r.collected, ...costs(spend, r)
        };
    });
    // Advertisements that came with utm_ marks of their own, without a link from here
    const tagged = Object.values(found).filter((r) => !r.link).map((r) => ({ ...r, link: undefined }));
    res.json({ items, tagged, platforms: AdLink.PLATFORMS });
};

function read(body) {
    const name = str(body.name, 120);
    if (!name) throw new HttpError(400, 'اكتب اسم الإعلان. / Write the name of the advertisement.');
    let target = str(body.target, 300) || '/';
    // an address of this website copied whole is accepted; anything else opens the home page
    target = target.replace(/^https?:\/\/(www\.)?nibras-ac\.com/i, '') || '/';
    if (safeTarget(target) !== target) throw new HttpError(400, 'الصفحة لازم تكون من موقع نبراس. / The page must be on the Nibras website.');
    return { name, platform: AdLink.PLATFORMS.includes(body.platform) ? body.platform : 'other', target };
}

exports.create = async (req, res) => {
    const data = read(req.body);
    for (let i = 0; i < 6; i += 1) {
        try {
            const ad = await AdLink.create({ ...data, code: newCode(), createdBy: req.user.id });
            await audit.record(req, { action: 'ad.created', resource: 'website', resourceId: ad._id, summary: `${ad.name} (${ad.platform})` });
            return res.status(201).json({ item: { id: ad._id, code: ad.code, url: `${siteUrl()}/a/${ad.code}` } });
        } catch (e) {
            if (e.code !== 11000) throw e;   // the code was taken: another one
        }
    }
    throw new HttpError(500, 'حاول تاني. / Try again.');
};

exports.update = async (req, res) => {
    const ad = await AdLink.findById(oid(req.params.id));
    if (!ad) throw new HttpError(404, 'Not found.');
    if (req.body.active !== undefined) ad.active = req.body.active === true;
    if (req.body.name !== undefined) Object.assign(ad, read({ name: req.body.name, platform: req.body.platform ?? ad.platform, target: req.body.target ?? ad.target }));
    const renamed = ad.isModified('name') || ad.isModified('platform');
    await ad.save();
    if (renamed) {
        const set = { $set: { 'ad.name': ad.name, 'ad.platform': ad.platform } };
        await Promise.all([Customer.updateMany({ 'ad.link': ad._id }, set), Inquiry.updateMany({ 'ad.link': ad._id }, set)]);
    }
    await audit.record(req, { action: 'ad.updated', resource: 'website', resourceId: ad._id, summary: ad.name });
    res.json({ item: { id: ad._id } });
};

// What was paid to the platform for this advertisement (written by hand)
exports.addSpend = async (req, res) => {
    const amount = Number(req.body.amount);
    const currency = str(req.body.currency, 5).toUpperCase();
    if (!(amount > 0) || amount > 1e9) throw new HttpError(400, 'اكتب المبلغ. / Write the amount.');
    if (!/^[A-Z]{3}$/.test(currency)) throw new HttpError(400, 'اختر العملة. / Choose the currency.');
    const ad = await AdLink.findByIdAndUpdate(oid(req.params.id), { $push: { spend: { amount: M.round(amount, 2), currency, date: parseDate(req.body.date) || new Date(), note: str(req.body.note, 200), by: req.user.id } } }, { returnDocument: 'after' });
    if (!ad) throw new HttpError(404, 'Not found.');
    await audit.record(req, { action: 'ad.spend_added', resource: 'website', resourceId: ad._id, summary: `${ad.name}: ${amount} ${currency}` });
    res.status(201).json({ ok: true });
};

exports.removeSpend = async (req, res) => {
    const ad = await AdLink.findById(oid(req.params.id));
    const entry = ad && ad.spend.id(req.params.entryId);
    if (!entry) throw new HttpError(404, 'Not found.');
    const text = `${ad.name}: ${entry.amount} ${entry.currency}`;
    entry.deleteOne();
    await ad.save();
    await audit.record(req, { action: 'ad.spend_removed', resource: 'website', resourceId: ad._id, summary: text });
    res.json({ ok: true });
};
