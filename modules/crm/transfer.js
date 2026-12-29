const Customer = require('../../models/Customer');
const CustomerEvent = require('../../models/CustomerEvent');
const Task = require('../../models/Task');
const User = require('../../models/User');
const audit = require('../../lib/audit');
const { teamOf } = require('../../lib/teams');
const { addEvent, notify } = require('./service');

// Moving customers between employees. The old owner stays in ownerHistory with the dates,
// so reports for past periods still credit the right person.

function closeAndOpen(customer, toUserId, toTeam, byUserId, reason) {
    const now = new Date();
    const open = (customer.ownerHistory || []).find((h) => !h.to);
    if (open) open.to = now;
    customer.ownerHistory.push({ owner: toUserId, team: toTeam, from: now, by: byUserId, reason });
    customer.owner = toUserId;
    customer.team = toTeam;
}

async function transferCustomer(req, customer, toUserId, reason, { quiet = false } = {}) {
    const fromUserId = customer.owner;
    const toTeam = await teamOf(toUserId);
    const target = await User.findById(toUserId).select('name');
    closeAndOpen(customer, toUserId, toTeam, req.user.id, reason);
    await customer.save();
    // Open follow-ups for this customer go with the file
    const tasks = await Task.updateMany(
        { customer: customer._id, status: 'open', assignee: fromUserId || { $exists: true } },
        { $set: { assignee: toUserId, team: toTeam } }
    );
    await addEvent(req, customer._id, 'transferred', `Transferred to ${target ? target.name : toUserId}`, {
        meta: { from: fromUserId ? String(fromUserId) : null, to: String(toUserId), reason, tasks: tasks.modifiedCount }
    });
    await audit.record(req, {
        action: 'customer.transferred', resource: 'customers', resourceId: customer._id,
        summary: `${customer.customerNo} → ${target ? target.name : toUserId}`, reason,
        changes: { owner: { from: fromUserId ? String(fromUserId) : null, to: String(toUserId) } }
    });
    if (!quiet) await notify(toUserId, {
        type: 'customer_assigned',
        titleAr: `تم إسناد العميل ${customer.customerNo} إليك`,
        titleEn: `Customer ${customer.customerNo} was assigned to you`,
        bodyAr: customer.nameAr,
        bodyEn: customer.nameEn || customer.nameAr,
        link: `/customers/${customer._id}`
    });
}

// Everything one employee holds, to another: customers, enrollments (finished ones too, so the whole
// file is with one person), certificates, open tasks and complaints, and requests waiting for them.
// Used when they leave, when they are deleted, and on its own while both keep working (24 Dec 2026).
// Money already collected, commissions, attendance and pay stay with whoever earned them.
async function transferAllFrom(req, { from, to, reason, summary = 'Transferred with the files of a departing employee' }) {
    const Enrollment = require('../../models/Enrollment');
    const Complaint = require('../../models/Complaint');
    const Certificate = require('../../models/Certificate');
    const AccessRequest = require('../../models/AccessRequest');
    const toTeam = await teamOf(to);
    const now = new Date();
    const set = { owner: to, team: toTeam };
    // In bulk, so hundreds of files move in one go: the open entry of the history is closed, then
    // the new one is added with the new owner. Repeating it after a failure moves only what is left.
    const move = async (Model, filter) => {
        await Model.updateMany({ ...filter, 'ownerHistory.0': { $exists: true } }, { $set: { 'ownerHistory.$[h].to': now } }, { arrayFilters: [{ 'h.to': null }] });
        await Model.updateMany(filter, { $set: set, $push: { ownerHistory: { ...set, from: now, by: req.user.id, reason } }, $inc: { __v: 1 } });
    };

    const ids = (await Customer.find({ owner: from, status: { $ne: 'merged' } }).select('_id').lean()).map((x) => x._id);
    if (ids.length) {
        await move(Customer, { _id: { $in: ids }, owner: from });
        await CustomerEvent.insertMany(ids.map((customer) => ({
            customer, type: 'transferred', summary, actor: req.user.id, actorName: req.user.name, section: 'general', meta: { from: String(from), to: String(to), reason }
        })), { ordered: false }).catch((err) => console.error('Timeline write failed: transferred', err.message));
    }
    const enrollments = await Enrollment.countDocuments({ owner: from });
    if (enrollments) await move(Enrollment, { owner: from });
    const [certificates, tasks, complaints] = await Promise.all([
        Certificate.updateMany({ owner: from }, { $set: set }),
        Task.updateMany({ assignee: from, status: 'open' }, { $set: { assignee: to, team: toTeam } }),
        Complaint.updateMany({ assignee: from, status: { $in: ['open', 'in_progress'] } }, { $set: { assignee: to, team: toTeam } }),
        AccessRequest.updateMany({ approver: from, status: 'pending' }, { $set: { approver: to } })
    ]);
    if (ids.length || tasks.modifiedCount || enrollments || complaints.modifiedCount) {
        await notify(to, {
            type: 'customer_assigned',
            titleAr: `تم إسناد ${ids.length} عميل و${tasks.modifiedCount} مهمة إليك`,
            titleEn: `${ids.length} customers and ${tasks.modifiedCount} tasks were assigned to you`,
            link: '/customers?mine=1'
        });
    }
    return { customers: ids.length, tasks: tasks.modifiedCount, enrollments, complaints: complaints.modifiedCount, certificates: certificates.modifiedCount };
}

module.exports = { transferCustomer, transferAllFrom };
