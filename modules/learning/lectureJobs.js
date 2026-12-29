const Lecture = require('../../models/Lecture');
const Cohort = require('../../models/Cohort');
const User = require('../../models/User');
const L = require('../../lib/lectures');
const zoom = require('../../lib/zoom');
const customerEmails = require('../../lib/customerEmails');
const { notify, getSetting } = require('../crm/service');

// Run by the reminder job (Vercel Cron):
//  - members get an email for lectures in the next 30 hours (the day before), and another one
//    about an hour before when the job runs hourly (Vercel Pro); the email links to their page
//    on the website, never to Zoom
//  - finished Zoom lectures get their attendance and recording from Zoom
// Each lecture is handled on its own, so one failure does not stop the others.

const BCC_CHUNK = 40;

function when(date, timeZone) {
    const opts = { timeZone, weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' };
    return {
        ar: new Intl.DateTimeFormat('ar-EG', opts).format(date),
        en: new Intl.DateTimeFormat('en-GB', opts).format(date)
    };
}

// The group's name, or the program's for a lecture of the whole program
async function ownerName(l) {
    if (l.cohort) return ((await Cohort.findById(l.cohort).select('nameAr').lean()) || {}).nameAr || '';
    return ((await require('../../models/Course').findById(l.program).select('titleAr').lean()) || {}).titleAr || '';
}

// Everyone the lecture is for: their portal accounts and their email addresses
async function contactsOf(l) {
    const members = await require('./groups').audienceOf(l, 'contact.email user');
    const userIds = members.map((m) => m.customer && m.customer.user).filter(Boolean);
    const users = await User.find({ _id: { $in: userIds } }).select('email').lean();
    const userEmail = Object.fromEntries(users.map((u) => [String(u._id), u.email]));
    const emails = new Set();
    for (const m of members) {
        if (!m.customer) continue;
        const e = (m.customer.contact && m.customer.contact.email) || (m.customer.user && userEmail[String(m.customer.user)]);
        if (e) emails.add(String(e).toLowerCase());
    }
    return { userIds, emails: [...emails] };
}

async function emailAll(list, content) {
    let sent = 0;
    for (let i = 0; i < list.length; i += BCC_CHUNK) {
        const r = await customerEmails.lecture(list.slice(i, i + BCC_CHUNK), content);
        if (r.sent || r.kept) sent += Math.min(BCC_CHUNK, list.length - i);
    }
    return sent;
}

// A lecture was cancelled, or moved to another time (was: the old time): everyone it is for is told
// at once, on their page and by email. Never fails the change itself.
async function announce(l, change, { was = null } = {}) {
    try {
        const timeZone = await getSetting('attendance.timeZone');
        const at = when(l.startsAt, timeZone);
        const old = was ? when(was, timeZone) : null;
        const { userIds, emails } = await contactsOf(l);
        const cancelled = change === 'cancelled';
        for (const uid of userIds) {
            await notify(uid, {
                type: cancelled ? 'lecture_cancelled' : 'lecture_moved',
                titleAr: `${cancelled ? 'اتلغت محاضرة' : 'ميعاد محاضرة اتغير'}: ${l.titleAr}`.slice(0, 200),
                titleEn: `${cancelled ? 'Lecture cancelled' : 'Lecture time changed'}: ${l.titleEn || l.titleAr}`.slice(0, 200),
                bodyAr: cancelled ? `كانت ${at.ar}` : `الميعاد الجديد: ${at.ar}`,
                bodyEn: cancelled ? `It was on ${at.en}` : `New time: ${at.en}`,
                link: '/my-lectures',
                dedupeKey: cancelled ? `lecture-cancelled:${l._id}:${uid}` : undefined
            });
        }
        return await emailAll(emails, { group: await ownerName(l), title: l.titleAr, at, was: old, change });
    } catch (err) {
        console.error('Lecture notice failed:', String(l._id), change, err.message);
        return 0;
    }
}

// On the phone and the website only: a new lecture, or its recording is ready to watch
async function alertAll(l, what) {
    const at = when(l.startsAt, await getSetting('attendance.timeZone'));
    const { userIds } = await contactsOf(l);
    const rec = what === 'recording';
    for (const uid of userIds) {
        await notify(uid, {
            type: rec ? 'recording_ready' : 'lecture_new',
            titleAr: `${rec ? 'تسجيل المحاضرة جاهز' : 'محاضرة جديدة'}: ${l.titleAr}`.slice(0, 200), titleEn: `${rec ? 'The recording is ready' : 'New lecture'}: ${l.titleEn || l.titleAr}`.slice(0, 200),
            bodyAr: rec ? '' : at.ar, bodyEn: rec ? '' : at.en, link: '/my-lectures', dedupeKey: `lecture-${what}:${l._id}:${uid}`
        });
    }
    return userIds.length;
}

async function remind(l, timeZone, { soon = false } = {}) {
    const { userIds, emails } = await contactsOf(l);
    const at = when(l.startsAt, timeZone);
    for (const uid of soon ? [] : userIds) {
        await notify(uid, {
            type: 'lecture_reminder',
            titleAr: `محاضرة قادمة: ${l.titleAr}`,
            titleEn: `Upcoming lecture: ${l.titleEn || l.titleAr}`,
            bodyAr: at.ar, bodyEn: at.en,
            link: '/my-lectures',
            dedupeKey: `lecture:${l._id}:${l.startsAt.toISOString()}:${uid}`
        });
    }
    const sent = await emailAll(emails, { group: await ownerName(l), title: l.titleAr, at, soon });
    if (soon) {
        l.remindedSoonAt = new Date();
        await l.save();
        return sent;
    }
    l.remindedAt = new Date();
    await l.save();
    return sent;
}

async function run() {
    const out = { reminded: 0, emails: 0, synced: 0, errors: 0 };
    const now = Date.now();
    const timeZone = await getSetting('attendance.timeZone');

    // about an hour before (only when the job runs hourly)
    const soon = await Lecture.find({ status: 'scheduled', remindedSoonAt: null, startsAt: { $gt: new Date(now), $lte: new Date(now + 90 * 60e3) } }).limit(20);
    for (const l of soon) {
        try {
            out.emails += await remind(l, timeZone, { soon: true });
            out.reminded++;
        } catch (err) {
            out.errors++;
            console.error('Lecture reminder failed:', l._id, err.message);
        }
    }

    const upcoming = await Lecture.find({ status: 'scheduled', remindedAt: null, startsAt: { $gt: new Date(now + 90 * 60e3), $lte: new Date(now + 30 * 3600e3) } }).limit(20);
    for (const l of upcoming) {
        try {
            out.emails += await remind(l, timeZone);
            out.reminded++;
        } catch (err) {
            out.errors++;
            console.error('Lecture reminder failed:', l._id, err.message);
        }
    }

    if (zoom.isConfigured()) {
        const { _syncLecture } = require('./groupController');
        // Ended in the last week; never synced, or synced before Zoom finished the recording
        const candidates = await Lecture.find({
            status: 'scheduled', 'zoom.managed': true,
            startsAt: { $gte: new Date(now - 7 * 864e5), $lte: new Date(now) },
            $or: [{ attendanceSyncedAt: null }, { 'recordings.source': { $ne: 'zoom' }, startsAt: { $gte: new Date(now - 3 * 864e5) } }]
        }).limit(30);
        for (const l of candidates.filter((x) => L.endOf(x).getTime() < now - 30 * 60e3).slice(0, 10)) {
            try {
                await _syncLecture(l);
                out.synced++;
            } catch (err) {
                out.errors++;
                await Lecture.updateOne({ _id: l._id }, { $set: { 'zoom.lastError': `Sync: ${err.message}`.slice(0, 500) } });
            }
        }
    }
    return out;
}

module.exports = { alertAll, run, announce, ownerName };
