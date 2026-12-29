const mongoose = require('mongoose');
const Broadcast = require('../../models/Broadcast');
const Notification = require('../../models/Notification');
const DeviceToken = require('../../models/DeviceToken');
const User = require('../../models/User');
const Enrollment = require('../../models/Enrollment');
const Customer = require('../../models/Customer');
const push = require('../../lib/push');
const audit = require('../../lib/audit');
const { HttpError } = require('../../lib/http');

// "Send an alert": the owner and the general manager write a discount or a piece of news, and it
// reaches the phones and the alerts list of whoever they choose.

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const oid = (v) => (typeof v === 'string' && mongoose.Types.ObjectId.isValid(v) ? new mongoose.Types.ObjectId(v) : null);
const CHUNK = 200;
const AT_ONCE = 20;
const CUSTOMER_ROLES = ['customer', 'student', 'user'];
const ACTIVE = { status: { $ne: 'disabled' }, deletedAt: null };
const ids = (list) => [...new Set(list.filter(Boolean).map(String))];

async function studentsOf(filter) {
    const customers = await Enrollment.distinct('customer', { ...filter, status: { $in: Enrollment.OPEN_STATUSES } });
    return ids(await Customer.distinct('user', { _id: { $in: customers }, status: { $ne: 'merged' }, user: { $ne: null } }));
}

// The accounts a message goes to
async function peopleOf({ audience, target }) {
    const staff = { role: { $nin: CUSTOMER_ROLES }, ...ACTIVE };
    if (audience === 'staff') return ids(await User.distinct('_id', staff));
    if (audience === 'team') {
        const team = await require('../../models/Team').findById(target).select('leader manager').lean();
        const members = await require('../../models/Employee').distinct('user', { team: target, status: 'active' });
        return ids(await User.distinct('_id', { ...staff, _id: { $in: [...members, team && team.leader, team && team.manager].filter(Boolean) } }));
    }
    const all = { role: { $in: CUSTOMER_ROLES }, ...ACTIVE };
    if (audience === 'customers') return ids(await User.distinct('_id', all));
    const studying = await studentsOf(audience === 'program' ? { program: target } : {});
    return ids(await User.distinct('_id', { ...all, _id: { [audience === 'not_studying' ? '$nin' : '$in']: studying } }));
}

async function readAudience(q) {
    const audience = String(q.audience || '');
    if (!Broadcast.schema.path('audience').enumValues.includes(audience)) throw new HttpError(400, 'اختر هيوصل لمين. / Choose who gets it.');
    if (!['program', 'team'].includes(audience)) return { audience, target: null, targetName: '' };
    const target = oid(q.target);
    const doc = target && (audience === 'program' ? await require('../../models/Course').findById(target).select('titleAr').lean() : await require('../../models/Team').findById(target).select('nameAr').lean());
    if (!doc) throw new HttpError(400, audience === 'program' ? 'اختر البرنامج. / Choose the program.' : 'اختر الفريق. / Choose the team.');
    return { audience, target, targetName: doc.titleAr || doc.nameAr };
}
const kindOf = (v, audience) => (v === 'offer' && !['staff', 'team'].includes(audience) ? 'offer' : 'news');

// GET /broadcasts/reach?audience&target&kind: how many it would reach, before sending
exports.reach = async (req, res) => {
    const a = await readAudience(req.query);
    const type = kindOf(req.query.kind, a.audience);
    const people = await peopleOf(a);
    const phones = await DeviceToken.distinct('user', { user: { $in: people }, ...push.wants(type) });
    res.json({ people: people.length, onPhone: phones.length });
};

exports.list = async (req, res) => {
    res.json({ items: await Broadcast.find().sort({ createdAt: -1 }).limit(50).select('kind title body audience targetName status people phones byName createdAt').lean() });
};

exports.create = async (req, res) => {
    const title = str(req.body.title, 80), body = str(req.body.body, 400);
    if (title.length < 3) throw new HttpError(400, 'اكتب عنوان الإشعار. / Write the title.');
    const a = await readAudience(req.body);
    const kind = kindOf(req.body.kind, a.audience);
    // pressed twice, or sent again from another window
    if (await Broadcast.exists({ title, body, audience: a.audience, target: a.target, createdAt: { $gte: new Date(Date.now() - 10 * 60e3) } })) {
        throw new HttpError(409, 'نفس الإشعار اتبعت من شوية. / The same message was sent a few minutes ago.', 'DUPLICATE');
    }
    const people = await peopleOf(a);
    if (!people.length) throw new HttpError(400, 'مفيش حد في الاختيار ده. / Nobody is in this choice.', 'NOBODY');
    const b = await Broadcast.create({ kind, title, body, ...a, people: people.length, by: req.user.id, byName: req.user.name });
    await audit.record(req, { action: 'broadcast.sent', resource: 'customers', resourceId: b._id, summary: `${title} → ${a.audience}${a.targetName ? `: ${a.targetName}` : ''} (${people.length})` });
    deliver(b, people).catch((e) => console.error('Broadcast stopped:', String(b._id), e.message));
    res.status(201).json({ item: b });
};

// Saved in each person's list, then to the phones of those who have the app. A person is told once,
// however many times this runs: the saved alert is the mark that they were.
async function deliver(b, people) {
    let phones = 0;
    for (let i = 0; i < people.length; i += CHUNK) {
        const part = people.slice(i, i + CHUNK);
        const key = (id) => `broadcast:${b._id}:${id}`;
        const had = new Set(await Notification.distinct('dedupeKey', { dedupeKey: { $in: part.map(key) } }));
        const docs = part.filter((id) => !had.has(key(id))).map((user) => ({ _id: new mongoose.Types.ObjectId(), user, type: b.kind, titleAr: b.title, bodyAr: b.body, link: '', dedupeKey: key(user) }));
        if (!docs.length) continue;
        await Notification.insertMany(docs, { ordered: false });
        const on = new Set((await DeviceToken.distinct('user', { user: { $in: part }, ...push.wants(b.kind) })).map(String));
        const go = docs.filter((n) => on.has(String(n.user)));
        for (let j = 0; j < go.length; j += AT_ONCE) {
            const done = await Promise.allSettled(go.slice(j, j + AT_ONCE).map((n) => push.send(n)));
            phones += done.reduce((x, r) => x + (r.status === 'fulfilled' ? r.value : 0), 0);
        }
        await Broadcast.updateOne({ _id: b._id }, { $set: { phones } });
    }
    await Broadcast.updateOne({ _id: b._id }, { $set: { status: 'sent', phones, sentAt: new Date() } });
}

// The server stopped in the middle of one: the rest get theirs
exports.resume = async () => {
    const list = await Broadcast.find({ status: 'sending', updatedAt: { $lt: new Date(Date.now() - 10 * 60e3) } }).limit(5);
    for (const b of list) await deliver(b, await peopleOf(b));
    return list.length;
};
exports._deliver = deliver;
exports._peopleOf = peopleOf;
