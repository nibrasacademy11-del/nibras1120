// The conversation of a training group, in the phone app (25 Dec 2026): its active members and the
// staff who run the groups. Messages, files, polls, likes and replies. A person removes their own
// message; staff remove any, and see the ones a member reported. A member hides someone from their
// own side (a block), bad words are not accepted, and staff can stop a member from writing.
const mongoose = require('mongoose');
const ChatBlock = require('../../models/ChatBlock');
const Cohort = require('../../models/Cohort');
const CohortMember = require('../../models/CohortMember');
const GroupMessage = require('../../models/GroupMessage');
const GroupRead = require('../../models/GroupRead');
const User = require('../../models/User');
const storage = require('../../lib/storage');
const { HttpError } = require('../../lib/http');
const { hasBadWords } = require('../../lib/wordFilter');
const { notify } = require('../crm/service');
const groups = require('./groups');

const PAGE = 40;
const FILE_MAX = 15 * 1024 * 1024;
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const runsGroups = (user) => user.isStaff && (user.grants || {})['programs.update'] === 'all';
const gone = () => new HttpError(404, 'المجموعة غير موجودة. / Group not found.', 'NOT_FOUND');
const SAFE = '_id nameAr nameEn instructor schedule startDate endDate status program';

// The group, when this person may be in its conversation; anyone else is told it does not exist
async function open(req, id) {
    const cohort = await Cohort.findOne({ _id: id, status: { $ne: 'cancelled' } }).select(SAFE).populate('program', 'titleAr titleEn').lean();
    if (!cohort) throw gone();
    if (runsGroups(req.user)) return cohort;
    if (req.user.isStaff) throw gone();
    const files = await groups.customerIdsOfUser(req.user.id);
    if (!files.length || !await CohortMember.exists({ cohort: id, customer: { $in: files }, status: 'active' })) throw gone();
    return cohort;
}
async function openMessage(req) {
    const m = await GroupMessage.findOne({ _id: req.params.id, deletedAt: null });
    if (!m) throw gone();
    await open(req, m.cohort);
    return m;
}

// Those whose messages this person does not see
const hiddenFrom = async (userId) => (await ChatBlock.find({ user: userId }).select('blocked').lean()).map((b) => b.blocked);

const lastText = (m) => (!m ? '' : m.text || (m.poll ? m.poll.question : m.file ? m.file.name : ''));
function view(m, req) {
    const me = String(req.user.id);
    const mine = String(m.author) === me;
    if (m.deletedAt) return { _id: m._id, at: m.createdAt, deleted: true, mine, name: m.authorName };
    const out = {
        _id: m._id, at: m.createdAt, name: m.authorName, staff: m.staff, mine, text: m.text,
        file: m.file ? { name: m.file.name, mimetype: m.file.mimetype, size: m.file.size } : null,
        replyTo: m.replyTo || null, likes: m.likes.length, liked: m.likes.some((u) => String(u) === me), poll: null
    };
    if (m.poll) {
        const vote = m.votes.find((v) => String(v.user) === me);
        out.poll = { question: m.poll.question, options: m.poll.options.map((text, i) => ({ text, n: m.votes.filter((v) => v.option === i).length })), mine: vote ? vote.option : null, total: m.votes.length };
    }
    if (runsGroups(req.user)) out.reports = m.reports.length;
    return out;
}

exports.list = async (req, res) => {
    let ids;
    if (runsGroups(req.user)) ids = (await Cohort.find({ status: { $in: ['planned', 'open', 'running'] } }).select('_id').sort({ createdAt: -1 }).limit(200).lean()).map((c) => c._id);
    else if (req.user.isStaff) return res.json({ items: [], unread: 0 });
    else ids = (await CohortMember.find({ customer: { $in: await groups.customerIdsOfUser(req.user.id) }, status: 'active' }).select('cohort').lean()).map((m) => m.cohort);
    const hidden = await hiddenFrom(req.user.id);
    const [cohorts, members, last, reads] = await Promise.all([
        Cohort.find({ _id: { $in: ids }, status: { $ne: 'cancelled' } }).select(SAFE).populate('program', 'titleAr titleEn').lean(),
        CohortMember.aggregate([{ $match: { cohort: { $in: ids }, status: 'active' } }, { $group: { _id: '$cohort', n: { $sum: 1 } } }]),
        GroupMessage.aggregate([{ $match: { cohort: { $in: ids }, deletedAt: null, author: { $nin: hidden } } }, { $sort: { _id: -1 } }, { $group: { _id: '$cohort', m: { $first: '$$ROOT' } } }, { $project: { 'm.votes': 0, 'm.likes': 0, 'm.reports': 0 } }]),
        GroupRead.find({ user: req.user.id, cohort: { $in: ids } }).lean()
    ]);
    const by = (rows, k = '_id') => Object.fromEntries(rows.map((r) => [String(r[k]), r]));
    const n = by(members), lastOf = by(last), readOf = by(reads, 'cohort');
    const me = new mongoose.Types.ObjectId(String(req.user.id));
    const items = await Promise.all(cohorts.map(async (c) => {
        const id = String(c._id), m = lastOf[id] && lastOf[id].m, r = readOf[id];
        const unread = m ? await GroupMessage.countDocuments({ cohort: c._id, deletedAt: null, author: { $nin: [me, ...hidden] }, createdAt: { $gt: (r && r.readAt) || new Date(0) } }).limit(99) : 0;
        return { ...c, members: (n[id] || { n: 0 }).n, muted: !!(r && r.muted), unread, last: m ? { at: m.createdAt, name: m.authorName, mine: String(m.author) === String(req.user.id), text: lastText(m) } : null };
    }));
    items.sort((a, b) => +new Date((b.last && b.last.at) || b.startDate || 0) - +new Date((a.last && a.last.at) || a.startDate || 0));
    res.json({ items, unread: items.reduce((s, x) => s + (x.muted ? 0 : x.unread), 0) });
};

// The group's page: its files and people. Members see each other's first two names only.
exports.info = async (req, res) => {
    const c = await open(req, req.params.id);
    const manage = runsGroups(req.user);
    const hidden = await hiddenFrom(req.user.id);
    const [members, files, read, stopped] = await Promise.all([
        CohortMember.find({ cohort: c._id, status: 'active' }).populate('customer', 'nameAr user').limit(500).lean(),
        GroupMessage.find({ cohort: c._id, deletedAt: null, file: { $ne: null }, author: { $nin: hidden } }).sort({ _id: -1 }).limit(50).select('file createdAt').lean(),
        GroupRead.findOne({ cohort: c._id, user: req.user.id }).lean(),
        manage ? GroupRead.find({ cohort: c._id, stoppedAt: { $ne: null } }).select('stoppedName stoppedAt').sort({ stoppedAt: -1 }).lean() : []
    ]);
    const short = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).join(' ');
    res.json({
        ...c, muted: !!(read && read.muted), canManage: manage,
        ...(manage ? { stopped: stopped.map((r) => ({ _id: r._id, name: r.stoppedName, at: r.stoppedAt })) } : {}),
        files: files.map((f) => ({ _id: f._id, name: f.file.name, mimetype: f.file.mimetype, size: f.file.size, at: f.createdAt })),
        members: members.filter((m) => m.customer).map((m) => ({ name: short(m.customer.nameAr), me: String(m.customer.user || '') === String(req.user.id) }))
    });
};

exports.messages = async (req, res) => {
    const c = await open(req, req.params.id);
    const hidden = await hiddenFrom(req.user.id);
    const filter = { cohort: c._id, ...(hidden.length ? { author: { $nin: hidden } } : {}) };
    const { before, since } = req.query;
    // since: what was written or changed (a vote, a like, a removal) after the last look
    if (since && !Number.isNaN(Date.parse(since))) filter.updatedAt = { $gt: new Date(since) };
    else if (mongoose.isValidObjectId(before)) filter._id = { $lt: before };
    const now = new Date();
    const rows = await GroupMessage.find(filter).sort({ _id: -1 }).limit(since ? 200 : PAGE).lean();
    // a reply does not bring back the words of someone who was hidden
    const quoted = hidden.length ? rows.filter((m) => m.replyTo).map((m) => m.replyTo.message) : [];
    const away = quoted.length ? new Set((await GroupMessage.find({ _id: { $in: quoted }, author: { $in: hidden } }).select('_id').lean()).map((m) => String(m._id))) : null;
    if (away) for (const m of rows) if (m.replyTo && away.has(String(m.replyTo.message))) m.replyTo = null;
    const me = req.user.isStaff ? null : await User.findById(req.user.id).select('chatRulesAt').lean();
    const lastSeen = await GroupRead.findOneAndUpdate({ cohort: c._id, user: req.user.id }, before ? {} : { $set: { readAt: now } }, { upsert: true, new: false }).lean();
    res.json({ now, group: c, muted: !!(lastSeen && lastSeen.muted), canManage: runsGroups(req.user), stopped: !!(lastSeen && lastSeen.stoppedAt), rules: req.user.isStaff || !!(me && me.chatRulesAt), items: rows.reverse().map((m) => view(m, req)), more: !since && rows.length === PAGE });
};

exports.send = async (req, res) => {
    const c = await open(req, req.params.id);
    if (await GroupRead.exists({ cohort: c._id, user: req.user.id, stoppedAt: { $ne: null } })) throw new HttpError(403, 'أوقفت الأكاديمية الكتابة لك في هذه المجموعة. تواصل معنا للاستفسار. / The academy has stopped you from writing in this group. Contact us to ask why.', 'STOPPED');
    const text = str(req.body.text, 2000);
    const decent = (...x) => { if (x.some(hasBadWords)) throw new HttpError(400, 'في رسالتك كلمة غير لائقة. عدّلها ثم أرسلها. / Your message has a word that is not accepted. Change it and send again.', 'BAD_WORDS'); };
    decent(text);
    const doc = { cohort: c._id, author: req.user.id, staff: !!req.user.isStaff, text };
    if (req.file) {
        if (req.file.size > FILE_MAX) throw new HttpError(400, 'الملف أكبر من 15 ميجا. / The file is over 15 MB.', 'FILE_TOO_LARGE');
        const problem = storage.validate(req.file.buffer, req.file.mimetype);
        if (problem) throw new HttpError(400, `ارفع صورة أو ملف PDF أو Word. / ${problem}`, 'BAD_FILE');
        const name = str(req.body.fileName || Buffer.from(req.file.originalname || '', 'latin1').toString('utf8'), 160).replace(/[\\/:*?"<>|\r\n]/g, ' ') || 'file';
        decent(name);
        const saved = await storage.put(req.file.buffer, { filename: name });
        doc.file = { name, key: saved.key, mimetype: saved.mimetype, size: saved.size };
    }
    let poll = req.body.poll;
    if (typeof poll === 'string') { try { poll = JSON.parse(poll); } catch (e) { poll = null; } }
    if (poll) {
        const options = (Array.isArray(poll.options) ? poll.options : []).map((x) => str(x, 100)).filter(Boolean).slice(0, 6);
        const question = str(poll.question, 200);
        if (!question || options.length < 2) throw new HttpError(400, 'اكتب السؤال واختيارين على الأقل. / Write the question and at least two options.', 'BAD_POLL');
        decent(question, ...options);
        doc.poll = { question, options };
    }
    if (!doc.text && !doc.file && !doc.poll) throw new HttpError(400, 'اكتب رسالة. / Write a message.', 'EMPTY');
    if (mongoose.isValidObjectId(req.body.replyTo)) {
        const r = await GroupMessage.findOne({ _id: req.body.replyTo, cohort: c._id, deletedAt: null }).lean();
        if (r) doc.replyTo = { message: r._id, name: r.authorName, text: lastText(r).slice(0, 140) };
    }
    const user = await User.findById(req.user.id).select('name').lean();
    doc.authorName = String((user && user.name) || '').trim().split(/\s+/).slice(0, 2).join(' ') || '-';
    const m = await GroupMessage.create(doc);
    await GroupRead.updateOne({ cohort: c._id, user: req.user.id }, { $set: { readAt: m.createdAt } }, { upsert: true });
    res.status(201).json(view(m.toObject(), req));
    tell(c, m).catch((e) => console.error('Group alert failed:', e.message));
};

// One alert per group until the person opens it again, never one for each message
async function tell(c, m) {
    // the account each one has today: it may have been opened after they joined the group (29 Dec 2026)
    const members = await require('../../models/Customer').distinct('user', { _id: { $in: await CohortMember.distinct('customer', { cohort: c._id, status: 'active' }) }, user: { $ne: null } });
    const reads = Object.fromEntries((await GroupRead.find({ cohort: c._id }).lean()).map((r) => [String(r.user), r]));
    const hides = new Set((await ChatBlock.find({ blocked: m.author }).select('user').lean()).map((b) => String(b.user)));
    const staff = Object.values(reads).filter((r) => r.readAt).map((r) => String(r.user));   // those who follow the conversation
    for (const id of new Set([...members.map(String), ...staff])) {
        const r = reads[id];
        if (id === String(m.author) || hides.has(id) || (r && r.muted)) continue;
        await notify(id, {
            type: 'group_message', titleAr: c.nameAr, titleEn: c.nameEn || c.nameAr,
            bodyAr: `${m.authorName}: ${lastText(m)}`.slice(0, 200), bodyEn: `${m.authorName}: ${lastText(m)}`.slice(0, 200),
            link: `/groups/${c._id}?tab=grpChat`, dedupeKey: `chat:${c._id}:${id}:${r && r.readAt ? +new Date(r.readAt) : 0}`
        });
    }
}

exports.file = async (req, res) => {
    const m = await openMessage(req);
    const f = m.file && await storage.get(m.file.key);
    if (!f) throw gone();
    res.setHeader('Content-Type', f.mimetype);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(m.file.name)}`);
    res.send(f.data);
};

exports.like = async (req, res) => {
    const m = await openMessage(req);
    const has = m.likes.some((u) => String(u) === String(req.user.id));
    const after = await GroupMessage.findByIdAndUpdate(m._id, has ? { $pull: { likes: req.user.id } } : { $addToSet: { likes: req.user.id } }, { new: true }).lean();
    res.json(view(after, req));
};

exports.vote = async (req, res) => {
    const m = await openMessage(req);
    const option = Number(req.body.option);
    if (!m.poll || !Number.isInteger(option) || option < 0 || option >= m.poll.options.length) throw new HttpError(400, 'اختيار غير صحيح. / Invalid option.');
    m.votes = [...m.votes.filter((v) => String(v.user) !== String(req.user.id)), { user: req.user.id, option }];
    await m.save();
    res.json(view(m.toObject(), req));
};

// Kept on the message for the academy, and told once to those who may open the conversation
async function flag(m, userId) {
    if (m.reports.some((r) => String(r.user) === String(userId))) return;
    m.reports.push({ user: userId, at: new Date() });
    await m.save();
    const c = await Cohort.findById(m.cohort).select('nameAr nameEn').lean();
    const people = await User.find({ role: { $in: ['super_admin', 'assistant', 'customer_support'] }, status: 'active' }).select('_id').lean();
    for (const u of people) await notify(u._id, { type: 'group_report', titleAr: `بلاغ عن رسالة في ${c.nameAr}`, titleEn: `A reported message in ${c.nameEn || c.nameAr}`, bodyAr: `${m.authorName}: ${lastText(m)}`.slice(0, 200), link: `/groups/${m.cohort}?tab=grpChat`, dedupeKey: `report:${m._id}:${u._id}` });
}
exports.report = async (req, res) => {
    await flag(await openMessage(req), req.user.id);
    res.json({ ok: true });
};

// A member hides whoever wrote this message, in every group. The academy is told, as for a report;
// the other person is not. The academy's own messages cannot be hidden, only reported.
exports.block = async (req, res) => {
    const m = await openMessage(req);
    if (String(m.author) === String(req.user.id)) throw new HttpError(400, 'هذه رسالتك. / This is your own message.');
    if (m.staff || req.user.isStaff) throw new HttpError(400, 'لا يمكن حظر الأكاديمية، ويمكنك الإبلاغ عن الرسالة. / The academy cannot be blocked. You can report the message.', 'STAFF');
    await ChatBlock.updateOne({ user: req.user.id, blocked: m.author }, { $set: { name: m.authorName } }, { upsert: true });
    await flag(m, req.user.id);
    res.json({ ok: true, name: m.authorName });
};
exports.blocks = async (req, res) => {
    const rows = await ChatBlock.find({ user: req.user.id }).sort({ createdAt: -1 }).lean();
    res.json({ items: rows.map((b) => ({ _id: b._id, name: b.name, at: b.createdAt })) });
};
exports.unblock = async (req, res) => {
    const r = await ChatBlock.deleteOne({ _id: req.params.id, user: req.user.id });
    if (!r.deletedCount) throw new HttpError(404, 'غير موجود. / Not found.', 'NOT_FOUND');
    res.json({ ok: true });
};

// Staff stop a member from writing in one group. They still read, and their lectures are not touched.
exports.stop = async (req, res) => {
    const m = await openMessage(req);
    if (!runsGroups(req.user)) throw new HttpError(403, 'هذا الإجراء للإدارة. / Only management can do this.', 'FORBIDDEN');
    if (m.staff) throw new HttpError(400, 'لا يمكن إيقاف موظف. / A staff member cannot be stopped.', 'STAFF');
    await GroupRead.updateOne({ cohort: m.cohort, user: m.author }, { $set: { stoppedAt: new Date(), stoppedBy: req.user.id, stoppedName: m.authorName } }, { upsert: true });
    res.json({ ok: true, name: m.authorName });
};
exports.allow = async (req, res) => {
    if (!runsGroups(req.user)) throw gone();
    const c = await open(req, req.params.id);
    if (!mongoose.isValidObjectId(req.body.person)) throw gone();
    await GroupRead.updateOne({ _id: req.body.person, cohort: c._id }, { $set: { stoppedAt: null, stoppedBy: null } });
    res.json({ ok: true });
};
exports.agree = async (req, res) => {
    await User.updateOne({ _id: req.user.id, chatRulesAt: null }, { $set: { chatRulesAt: new Date() } });
    res.json({ ok: true });
};

exports.remove = async (req, res) => {
    const m = await openMessage(req);
    if (String(m.author) !== String(req.user.id) && !runsGroups(req.user)) throw new HttpError(403, 'تقدر تحذف رسائلك بس. / You can delete only your own messages.', 'FORBIDDEN');
    m.deletedAt = new Date(); m.deletedBy = req.user.id;
    await m.save();
    res.json(view(m.toObject(), req));
};

exports.mute = async (req, res) => {
    const c = await open(req, req.params.id);
    const muted = req.body.muted === true;
    await GroupRead.updateOne({ cohort: c._id, user: req.user.id }, { $set: { muted } }, { upsert: true });
    res.json({ muted });
};
