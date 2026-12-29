// A customer deletes their own account (28 Dec 2026, the owner's request; Google Play and Apple ask for
// it too). The request waits 30 days, in which the account works as before and the customer can change
// their mind. Then the hourly jobs erase it: the sign-in, the contact and identity details, documents,
// notes, messages and complaints. What stays is the academy's accounts (receipts, charges, enrollments,
// under the file's number only), certificates already issued, so they can still be verified, and the
// security log, which nothing can change.

const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const User = require('../../models/User');
const Customer = require('../../models/Customer');
const P = require('../../lib/permissions');
const sessions = require('../../lib/sessions');
const audit = require('../../lib/audit');
const storage = require('../../lib/storage');
const accountEmails = require('../../lib/accountEmails');
const { HttpError } = require('../../lib/http');
const { notify, addEvent } = require('../crm/service');

const DAYS = 30;
const GONE = 'عميل محذوف';
const GONE_EN = 'Deleted customer';
const m = (name) => require(`../../models/${name}`);

const state = (user) => (user.deletion && user.deletion.dueAt ? { requestedAt: user.deletion.requestedAt, dueAt: user.deletion.dueAt } : null);

function onlyCustomers(user) {
    if (P.isStaffRole(user.role)) throw new HttpError(403, 'حسابات الموظفين تُحذف من نظام الإدارة فقط. / Staff accounts are deleted from the management system only.', 'STAFF');
}

async function tellStaff(user, customer, { type, ar, en, key }) {
    const people = new Set((await User.find({ role: { $in: P.MANAGEMENT_ROLES }, status: 'active' }).select('_id').lean()).map((u) => String(u._id)));
    if (customer && customer.owner) people.add(String(customer.owner));
    const who = customer ? `${customer.customerNo} ${customer.nameAr}` : user.name;
    for (const id of people) {
        await notify(id, { type, titleAr: `${ar}: ${who}`.slice(0, 200), titleEn: `${en}: ${who}`.slice(0, 200), link: customer ? `/customers/${customer._id}` : '', dedupeKey: `${key}:${id}` });
    }
}

async function request(req, user) {
    onlyCustomers(user);
    if (state(user)) return state(user);
    const now = new Date();
    user.deletion = { requestedAt: now, dueAt: new Date(now.getTime() + DAYS * 24 * 60 * 60 * 1000) };
    await user.save();
    const customer = await Customer.findOne({ user: user._id });
    if (customer) await addEvent(req, customer._id, 'account', `The customer asked to delete their account; it is erased on ${user.deletion.dueAt.toISOString().slice(0, 10)}`);
    await audit.record(req, { action: 'account.deletion_requested', resource: 'users', resourceId: user._id, summary: 'Asked to delete their account' });
    await tellStaff(user, customer, { type: 'account_deletion', ar: 'عميل طلب حذف حسابه بعد 30 يوم', en: 'A customer asked to delete their account in 30 days', key: `del-ask:${user._id}:${now.getTime()}` });
    await accountEmails.deletionAsked(user, user.deletion.dueAt).catch(() => {});
    return state(user);
}

async function cancel(req, user) {
    if (!state(user)) return null;
    const asked = user.deletion.requestedAt.getTime();
    user.deletion = { requestedAt: null, dueAt: null };
    await user.save();
    const customer = await Customer.findOne({ user: user._id });
    if (customer) await addEvent(req, customer._id, 'account', 'The customer kept their account: the deletion request was cancelled');
    await audit.record(req, { action: 'account.deletion_cancelled', resource: 'users', resourceId: user._id, summary: 'Cancelled the request to delete their account' });
    await tellStaff(user, customer, { type: 'account_deletion', ar: 'عميل لغى طلب حذف حسابه', en: 'A customer kept their account', key: `del-keep:${user._id}:${asked}` });
    return null;
}

// Their file, and older files that were merged into it (those first)
async function filesOf(userId) {
    const files = await Customer.find({ user: userId });
    return [...(await Customer.find({ mergedInto: { $in: files.map((c) => c._id) } })), ...files];
}

// Every step can run twice: if one fails, the account is still due and the next hour finishes it. The
// sign-in account is emptied last. (modules/crm/customerDeletion.js: the management deletes a customer.)
async function eraseCustomer(customer, now) {
    const id = customer._id;
    const { email } = customer.contact;

    for (const d of await m('CustomerDocument').find({ customer: id }).select('versions.storageKey').lean()) {
        for (const v of d.versions) await storage.remove(v.storageKey);
        await m('CustomerDocument').deleteOne({ _id: d._id });
    }
    // a receipt that became a payment is part of the accounts; the others are erased
    for (const r of await m('TransferReceipt').find({ customer: id, status: { $ne: 'recorded' } }).select('file.storageKey').lean()) {
        await storage.remove(r.file.storageKey);
        await m('TransferReceipt').deleteOne({ _id: r._id });
    }
    await m('TransferReceipt').updateMany({ customer: id }, { $set: { name: GONE, phone: '' } });

    const orders = [{ customer: id }];
    if (email) orders.push({ customer: null, email });
    await m('Inquiry').updateMany({ $or: orders }, { $set: { name: GONE, email: '', phone: '-', message: '-', subject: '', country: '', 'application.nameEn': '', 'application.nationality': '', 'application.job': '', 'application.address': '' } });
    await m('Inquiry').updateMany({ customer: id, status: { $in: ['New', 'In Progress'] } }, { $set: { status: 'Closed' } });
    // what the staff were told about them, with their name and phone in it
    const mine = (await m('Inquiry').distinct('_id', { customer: id })).map((i) => `order:${i}:`);
    await m('Notification').deleteMany({ $or: [{ link: { $regex: `^/customers/${id}` } }, { titleAr: { $regex: `${customer.customerNo.replace(/[^A-Za-z0-9-]/g, '.')}(?![0-9])` } }, ...mine.map((k) => ({ dedupeKey: { $regex: `^${k}` } }))] });

    await Promise.all([
        ...['CustomerNote', 'Communication', 'Complaint', 'ProfileRequest', 'ReminderLog', 'AccessRequest'].map((x) => m(x).deleteMany({ customer: id })),
        m('CustomerEvent').deleteMany({ customer: id, section: { $ne: 'financial' } }),
        m('Task').updateMany({ customer: id }, { $set: { title: 'متابعة عميل محذوف', description: '', result: '' } }),
        m('Task').updateMany({ customer: id, status: 'open' }, { $set: { status: 'cancelled' } }),
        m('Satisfaction').updateMany({ customer: id }, { $set: { comment: '', previous: [] } }),
        m('LectureRating').updateMany({ customer: id }, { $set: { comment: '' } }),
        m('LectureAttendance').updateMany({ customer: id }, { $set: { registrantId: '', personalJoinUrl: '' } }),
        m('CohortMember').updateMany({ customer: id }, { $set: { customerUser: null } }),
        m('CohortMember').updateMany({ customer: id, status: 'active' }, { $set: { status: 'removed', removedAt: now, removeReason: 'Account deleted' } }),
        m('Enrollment').updateMany({ customer: id }, { $set: { notes: '', customerUser: null } }),
        m('Enrollment').updateMany({ customer: id, status: { $in: ['active', 'on_hold'] } }, { $set: { status: 'withdrawn', statusReason: GONE } }),
        m('OnlinePayment').updateMany({ customer: id }, { $set: { payer: { name: GONE, email: '', phone: '', country: '' } } }),
        m('IssuedDocument').updateMany({ customer: id }, { $set: { phone: '' } }),
        // the certificate itself stays as issued; an issued one refuses edits through its model
        m('Certificate').collection.updateMany({ customer: id }, { $set: { userId: null, 'delivery.emailedTo': '' } })
    ]);

    await Customer.collection.updateOne({ _id: id }, {
        $set: {
            nameAr: GONE, nameEn: GONE_EN, country: '', sourceDetail: '', tags: [], lostReason: '', user: null, nextFollowUpAt: null, archived: true, erasedAt: now, ...(customer.mergedInto ? {} : { status: 'inactive' }), updatedAt: now,
            identity: { nationality: '', nationalIdEnc: '', nationalIdIdx: '', nationalIdLast4: '', passportEnc: '', passportIdx: '', passportLast4: '', birthDate: null, gender: '' },
            contact: { phone: '', phoneNorm: '', phone2: '', whatsapp: '', email: '', address: '', city: '', job: '' }
        },
        $unset: { legacy: 1 }
    });
}

async function eraseUser(user, now) {
    const id = user._id;
    const GroupMessage = m('GroupMessage');
    const mine = await GroupMessage.find({ author: id }).select('file.key').lean();
    for (const x of mine) if (x.file && x.file.key) await storage.remove(x.file.key);
    const ids = mine.map((x) => x._id);
    await GroupMessage.updateMany({ 'replyTo.message': { $in: ids } }, { $set: { 'replyTo.name': 'عضو سابق', 'replyTo.text': '' } });
    await GroupMessage.updateMany({ author: id }, { $set: { authorName: 'عضو سابق', text: '', file: null, poll: null, votes: [], deletedAt: now } });
    await GroupMessage.updateMany({ $or: [{ likes: id }, { 'votes.user': id }] }, { $pull: { likes: id, votes: { user: id } } });
    await m('Certificate').collection.updateMany({ userId: id }, { $set: { userId: null } });
    await Promise.all(['DeviceToken', 'GroupRead', 'Notification', 'LoginAttempt', 'ProfileRequest', 'Session', 'ChatBlock'].map((x) => m(x).deleteMany({ user: id })));
    await m('ChatBlock').deleteMany({ blocked: id });
    await User.updateOne({ _id: id }, {
        $set: {
            name: GONE, email: `deleted-${id}@deleted.invalid`, phone: '', whatsapp: '', status: 'disabled', deletedAt: now, extraGrants: [], enrolledCourses: [], emailVerifiedAt: null,
            password: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10), tempPasswordEnc: '', mustChangePassword: false, deletion: { requestedAt: null, dueAt: null, by: null },
            twoFactor: { enabled: false, secretEnc: '', pendingSecretEnc: '', lastStep: -1, recoveryCodes: [] }
        },
        $inc: { tokenVersion: 1 },
        $unset: { refCode: 1, resetPasswordToken: 1, resetPasswordExpire: 1, emailVerifyToken: 1, emailVerifyExpire: 1, lastLoginAt: 1 }
    });
}

// The hourly job
async function runDue(now = new Date()) {
    const due = await User.find({ 'deletion.dueAt': { $ne: null, $lte: now }, deletedAt: null }).limit(50);
    let erased = 0;
    for (const user of due) {
        // became an employee meanwhile: staff accounts are never erased from here
        if (P.isStaffRole(user.role) || (await m('Employee').exists({ user: user._id }))) continue;
        try {
            const goodbye = { name: user.name, email: user.email };
            await User.updateOne({ _id: user._id }, { $set: { status: 'disabled' } });
            await sessions.revokeAllSessions(user._id, { reason: 'account_deleted' });
            const files = await filesOf(user._id);
            for (const c of files) await eraseCustomer(c, now);
            await eraseUser(user, now);
            // one the management started, and something interrupted: finished here, and no goodbye email
            const asked = !user.deletion.by;
            await audit.record(null, { action: 'account.erased', resource: 'users', resourceId: user._id, summary: `${asked ? 'Account erased 30 days after the customer asked' : 'Finished deleting an account'}${files.length ? ` (${files.map((c) => c.customerNo).join(', ')})` : ''}` });
            if (asked) await accountEmails.accountErased(goodbye).catch(() => {});
            erased += 1;
        } catch (e) {
            console.error('Erasing an account failed; it is tried again next hour:', String(user._id), e.message);
        }
    }
    return { due: due.length, erased };
}

module.exports = { DAYS, GONE, state, request, cancel, runDue, eraseCustomer, eraseUser };
