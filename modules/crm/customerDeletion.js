// The general manager or the chairman deletes a customer for good (29 Dec 2026, the owner's request).
// At once, unlike a customer's own request, which waits 30 days (modules/core/accountDeletion.js):
//   the whole customer: the file, everything in it and the website account; or
//   the website account alone: the file stays, and the same email can sign up again.
// What stays either way is the academy's accounts, under the file's number only, and certificates already
// issued. What the customer had not paid yet is dropped, and their programs are closed.

const User = require('../../models/User');
const Employee = require('../../models/Employee');
const Customer = require('../../models/Customer');
const Enrollment = require('../../models/Enrollment');
const F = require('../../models/finance');
const P = require('../../lib/permissions');
const audit = require('../../lib/audit');
const sessions = require('../../lib/sessions');
const accountEmails = require('../../lib/accountEmails');
const { HttpError } = require('../../lib/http');
const { tell, byWhom, addEvent } = require('./service');
const erasing = require('../core/accountDeletion');
const online = require('../pay/onlinePayments');
const remaining = require('../finance/remaining');

const m = (name) => require(`../../models/${name}`);
const str = (v, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const typed = (v) => str(v, 200).toUpperCase();

// Staff accounts, and accounts that have an employee file, are deleted from the employees page only
const isStaff = async (user) => P.isStaffRole(user.role) || !!(await Employee.exists({ user: user._id }));

async function fileOf(req) {
    const customer = await Customer.findById(req.params.id);
    if (!customer || customer.erasedAt) throw new HttpError(404, 'العميل ده مش موجود أو اتحذف قبل كده. / This customer does not exist or was already deleted.', 'NOT_FOUND');
    if (customer.status === 'merged') throw new HttpError(409, 'الملف ده اتدمج في ملف تاني. افتح الملف الأساسي واحذفه من هناك. / This file was merged into another. Open that one and delete it there.', 'MERGED');
    const user = customer.user ? await User.findOne({ _id: customer.user, deletedAt: null }) : null;
    const files = [...(await Customer.find({ mergedInto: customer._id })), customer];
    return { customer, user, files, ids: files.map((c) => c._id), staff: !!user && (await isStaff(user)) };
}

// Money that waits for somebody's decision comes first: afterwards nobody would know whose it was
async function waitingMoney(ids) {
    const by = { customer: { $in: ids } };
    const [payments, slips, refunds, gateway] = await Promise.all([
        F.Payment.countDocuments({ ...by, status: 'pending' }),
        m('TransferReceipt').countDocuments({ ...by, status: 'waiting' }),
        F.Approval.countDocuments({ ...by, status: 'pending', type: { $ne: 'discount' } }),
        m('OnlinePayment').countDocuments({ ...by, $or: [{ status: { $in: ['recording', 'review'] } }, { attention: { $ne: '' }, resolvedAt: null }] })
    ]);
    return { payments, slips, refunds, gateway };
}
const MONEY = {
    payments: ['فيه دفعة مستنية تأكيد المالية. أكدها أو ارفضها الأول.', 'A payment is waiting for finance. Confirm or reject it first.'],
    slips: ['فيه إيصال تحويل من العميل لسه ما اتراجعش. راجعه الأول.', 'A transfer receipt from the customer was not reviewed yet. Review it first.'],
    refunds: ['فيه طلب استرداد أو إلغاء دفعة مستني قرار. خده الأول.', 'A refund or a cancelled payment is waiting for a decision. Decide it first.'],
    gateway: ['فيه دفعة إلكترونية محتاجة مراجعة. راجعها الأول.', 'An online payment needs a look first.']
};

// GET /customers/:id/deletion: what goes and what stays, before anything is pressed
exports.preview = async (req, res) => {
    const { customer, user, ids, staff } = await fileOf(req);
    const by = { customer: { $in: ids } };
    const [documents, notes, contacts, receipts, certificates, programs, owed, waiting] = await Promise.all([
        m('CustomerDocument').countDocuments(by),
        m('CustomerNote').countDocuments(by),
        m('Communication').countDocuments(by),
        F.Payment.countDocuments({ ...by, status: 'confirmed' }),
        m('Certificate').countDocuments({ ...by, status: { $in: ['Valid', 'Suspended'] } }),
        Enrollment.countDocuments({ ...by, status: { $in: Enrollment.OPEN_STATUSES } }),
        remaining.owing(by),
        waitingMoney(ids)
    ]);
    const sums = {};
    for (const r of owed) sums[r.currency] = Math.round(((sums[r.currency] || 0) + r.remaining) * 1000) / 1000;
    res.json({
        id: customer._id, customerNo: customer.customerNo, name: customer.nameAr,
        account: user ? { id: user._id, email: user.email, staff } : null,
        email: (user && !staff && user.email) || customer.contact?.email || '',
        goes: { documents, notes, contacts, programs }, owed: Object.entries(sums).map(([currency, amount]) => ({ currency, amount })),
        stays: { receipts, certificates },
        waiting: Object.keys(MONEY).filter((k) => waiting[k]).map((k) => MONEY[k].join(' / '))
    });
};

// The account stops working now. If the rest is interrupted, the hourly job finishes it: the account is
// already due (accountDeletion.runDue)
async function stopAccount(req, user, files) {
    await Customer.updateMany({ user: user._id, _id: { $nin: files.map((c) => c._id) } }, { $set: { user: null } });
    const now = new Date();
    await User.updateOne({ _id: user._id }, { $set: { status: 'disabled', deletion: { requestedAt: now, dueAt: now, by: req.user.id } } });
    await sessions.revokeAllSessions(user._id, { reason: 'account_deleted' });
    return now;
}

const reasonOf = (req) => {
    const reason = str(req.body.reason);
    if (!reason) throw new HttpError(400, 'اكتب سبب الحذف. / Write the reason.', 'REASON_REQUIRED');
    return reason;
};
const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';

// POST /customers/:id/delete { confirm: the customer's number, reason, tellCustomer }
exports.remove = async (req, res) => {
    const { customer, user, files, ids, staff } = await fileOf(req);
    const reason = reasonOf(req);
    if (typed(req.body.confirm) !== customer.customerNo.toUpperCase()) throw new HttpError(400, 'اكتب رقم العميل زي ما هو عشان تأكد الحذف. / Type the customer number to confirm.', 'CONFIRM');
    const waiting = await waitingMoney(ids);
    const stop = Object.keys(MONEY).find((k) => waiting[k]);
    if (stop) throw new HttpError(409, MONEY[stop].join(' / '), 'MONEY_WAITING');

    const orders = await m('Inquiry').distinct('_id', { customer: { $in: ids } });
    if (await online.withdrawOpen({ $or: [{ customer: { $in: ids } }, { inquiry: { $in: orders } }] })) {
        throw new HttpError(409, 'العميل دفع من لينك الدفع دلوقتي حالاً. راجع الدفعة الأول. / The customer has just paid from a payment link. Look at the payment first.', 'JUST_PAID');
    }

    const goodbye = { name: customer.nameAr, email: (user && !staff && user.email) || customer.contact?.email || '' };
    const now = user && !staff ? await stopAccount(req, user, files) : new Date();
    await remaining.dropRemaining(req, await remaining.owing({ customer: { $in: ids } }), 'العميل اتحذف نهائياً');
    for (const c of files) await erasing.eraseCustomer(c, now);
    if (user && !staff) await erasing.eraseUser(user, now);

    await audit.record(req, { action: 'customer.deleted', resource: 'customers', resourceId: customer._id, summary: `${files.map((c) => c.customerNo).join(', ')} deleted for good${user && !staff ? ', with the website account' : ''}`, reason });
    await tell(req, { owner: customer.owner, team: customer.team }, {
        type: 'customer_deleted',
        titleAr: `اتحذف عميل نهائياً: ${firstName(customer.nameAr)} (${customer.customerNo})`, titleEn: `Customer deleted for good: ${firstName(customer.nameAr)} (${customer.customerNo})`,
        bodyAr: `بواسطة ${byWhom(req)} · ${reason}`, bodyEn: `By ${byWhom(req)} · ${reason}`
    });
    if (req.body.tellCustomer === true && goodbye.email) await accountEmails.accountErased(goodbye, { asked: false }).catch(() => {});
    res.json({ ok: true, customerNo: customer.customerNo, account: !!user && !staff });
};

// POST /customer-accounts/:id/delete { confirm: the customer's number, or the account's email, reason, tellCustomer }
exports.removeAccount = async (req, res) => {
    const user = await User.findOne({ _id: req.params.id, deletedAt: null });
    if (!user) throw new HttpError(404, 'الحساب غير موجود. / Account not found.', 'NOT_FOUND');
    if (await isStaff(user)) throw new HttpError(409, 'ده حساب موظف. حسابات الموظفين بتتحذف من صفحة الموظفين. / This is a staff account. Delete it from the employees page.', 'STAFF');
    const files = await Customer.find({ user: user._id });
    const reason = reasonOf(req);
    if (![user.email, ...files.map((c) => c.customerNo)].map((x) => x.toUpperCase()).includes(typed(req.body.confirm))) {
        throw new HttpError(400, 'اكتب رقم العميل أو إيميل الحساب زي ما هو عشان تأكد الحذف. / Type the customer number or the account email to confirm.', 'CONFIRM');
    }
    const goodbye = { name: user.name, email: user.email };
    // the files let go of the account first, so finishing an interrupted deletion never touches them
    await Customer.updateMany({ user: user._id }, { $set: { user: null } });
    const now = await stopAccount(req, user, []);
    await Promise.all(['CohortMember', 'Enrollment'].map((x) => m(x).updateMany({ customerUser: user._id }, { $set: { customerUser: null } })));
    await erasing.eraseUser(user, now);

    for (const c of files) {
        await addEvent(req, c._id, 'updated', `Website account deleted by ${req.user.name}: ${reason}`);
        await tell(req, { owner: c.owner, team: c.team }, {
            type: 'customer_deleted', titleAr: `اتحذف حساب الموقع بتاع ${c.nameAr}`, titleEn: `Website account deleted: ${c.nameAr}`,
            bodyAr: `ملفه لسه موجود · بواسطة ${byWhom(req)} · ${reason}`, bodyEn: `The file is still there · By ${byWhom(req)} · ${reason}`, link: `/customers/${c._id}`
        });
    }
    await audit.record(req, { action: 'customer_account.deleted', resource: 'customer_accounts', resourceId: user._id, summary: `Website account deleted for good${files.length ? ` (${files.map((c) => c.customerNo).join(', ')})` : ''}`, reason });
    if (req.body.tellCustomer === true) await accountEmails.accountErased(goodbye, { asked: false }).catch(() => {});
    res.json({ ok: true });
};
