const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../../models/User');
const Employee = require('../../models/Employee');
const Department = require('../../models/Department');
const Team = require('../../models/Team');
const audit = require('../../lib/audit');
const sessions = require('../../lib/sessions');
const { nextNumber } = require('../../lib/sequence');
const { HttpError, assertVersion, paging } = require('../../lib/http');
const { assertNotPrimaryOwner } = require('../../lib/owner');
const P = require('../../lib/permissions');
const { transferAllFrom } = require('../crm/transfer');

// Departments, teams and employee files. A staff member's sign-in account is a User;
// the Employee document holds the HR side and the history of moves between teams.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const oid = (v) => (v && mongoose.Types.ObjectId.isValid(v) ? new mongoose.Types.ObjectId(String(v)) : null);
const str = (v, max = 160) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const ADMIN_ROLES = ['super_admin'];

// ---- departments ----

exports.listDepartments = async (req, res) => {
    const items = await Department.find().sort({ active: -1, nameAr: 1 }).lean();
    res.json({ items });
};

exports.saveDepartment = async (req, res) => {
    const body = { nameAr: str(req.body.nameAr), nameEn: str(req.body.nameEn), manager: oid(req.body.manager), active: req.body.active !== false };
    if (!body.nameAr) throw new HttpError(400, 'اسم القسم مطلوب. / The department name is required.');
    let doc;
    if (req.params.id) {
        doc = await Department.findById(req.params.id);
        if (!doc) throw new HttpError(404, 'Not found.');
        assertVersion(doc, req.body.__v);
        const before = doc.toObject();
        doc.set(body);
        await doc.save();
        await audit.record(req, { action: 'department.updated', resource: 'teams', resourceId: doc._id, summary: `Department ${doc.nameAr}`, changes: audit.diff(before, doc.toObject(), Object.keys(body)) });
    } else {
        doc = await Department.create(body);
        await audit.record(req, { action: 'department.created', resource: 'teams', resourceId: doc._id, summary: `Department ${doc.nameAr}` });
    }
    res.json({ item: doc });
};

// ---- teams ----

exports.listTeams = async (req, res) => {
    const filter = req.scope === 'all' ? {} : { _id: { $in: req.user.teamIds } };
    const teams = await Team.find(filter).populate('leader', 'name email').populate('manager', 'name').populate('department', 'nameAr nameEn').sort({ active: -1, nameAr: 1 }).lean();
    const counts = await Employee.aggregate([{ $match: { status: 'active', team: { $in: teams.map((t) => t._id) } } }, { $group: { _id: '$team', n: { $sum: 1 } } }]);
    const byTeam = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
    // a leader who is not a member of the team keeps their own customers outside it: the page says so
    const leaders = await Employee.find({ user: { $in: teams.map((t) => t.leader?._id).filter(Boolean) } }).select('user team').lean();
    const teamOfLeader = Object.fromEntries(leaders.map((e) => [String(e.user), String(e.team || '')]));
    res.json({ items: teams.map((t) => ({ ...t, members: byTeam[String(t._id)] || 0, leaderOutside: !!t.leader && teamOfLeader[String(t.leader._id)] !== String(t._id) })) });
};

exports.saveTeam = async (req, res) => {
    const body = { nameAr: str(req.body.nameAr), nameEn: str(req.body.nameEn), department: oid(req.body.department), active: req.body.active !== false };
    if (!body.nameAr) throw new HttpError(400, 'اسم الفريق مطلوب. / The team name is required.');
    const leader = oid(req.body.leader);
    if (leader) {
        const u = await User.findById(leader).select('role status');
        if (!u || u.status === 'disabled' || !P.isStaffRole(u.role)) throw new HttpError(400, 'قائد الفريق يجب أن يكون موظفاً نشطاً. / The leader must be an active staff member.');
    }
    let doc;
    if (req.params.id) {
        doc = await Team.findById(req.params.id);
        if (!doc) throw new HttpError(404, 'Not found.');
        assertVersion(doc, req.body.__v);
        const before = doc.toObject();
        doc.set(body);
        if (String(doc.leader || '') !== String(leader || '')) {
            const now = new Date();
            const open = doc.leaderHistory.find((h) => !h.to);
            if (open) open.to = now;
            if (leader) doc.leaderHistory.push({ leader, from: now, by: req.user.id });
            doc.leader = leader;
        }
        await doc.save();
        await audit.record(req, { action: 'team.updated', resource: 'teams', resourceId: doc._id, summary: `Team ${doc.nameAr}`, changes: audit.diff(before, doc.toObject(), [...Object.keys(body), 'leader']) });
    } else {
        doc = await Team.create({ ...body, leader, leaderHistory: leader ? [{ leader, from: new Date(), by: req.user.id }] : [] });
        await audit.record(req, { action: 'team.created', resource: 'teams', resourceId: doc._id, summary: `Team ${doc.nameAr}` });
    }
    res.json({ item: doc });
};

// The teams one manager runs (role team_manager), chosen together. A team has one manager, so a team
// taken here leaves the manager it had. Its leader and members stay as they are.
exports.setManagedTeams = async (req, res) => {
    const user = await User.findById(req.params.id).select('name role status');
    if (!user || user.status === 'disabled' || P.normalizeRole(user.role) !== 'team_manager') throw new HttpError(400, 'اختر شخص دوره «مدير الفرق». / Choose someone whose role is teams manager.', 'NOT_A_MANAGER');
    if (!Array.isArray(req.body.teams) || req.body.teams.length > 200 || !req.body.teams.every(oid)) throw new HttpError(400, 'اختر الفرق. / Choose the teams.');
    const ids = [...new Set(req.body.teams.map(String))];
    const chosen = await Team.find({ _id: { $in: ids } }).select('nameAr manager').lean();
    if (chosen.length !== ids.length) throw new HttpError(400, 'فيه فريق مش موجود. / A team was not found.');
    const before = await Team.find({ manager: user._id }).select('nameAr').lean();
    await Team.updateMany({ manager: user._id, _id: { $nin: ids } }, { $set: { manager: null } });
    await Team.updateMany({ _id: { $in: ids } }, { $set: { manager: user._id } });
    const names = (list) => list.map((x) => x.nameAr).sort().join('، ');
    if (names(before) !== names(chosen)) {
        await audit.record(req, { action: 'team.manager_set', resource: 'teams', resourceId: user._id, summary: `Teams of ${user.name}`, changes: { teams: { from: names(before), to: names(chosen) } } });
        if (chosen.length) await require('../crm/service').notify(user._id, { type: 'team.manager', titleAr: `بقيت مدير: ${names(chosen)}`, titleEn: `You now manage: ${names(chosen)}`, link: '/my-team' });
    }
    res.json({ teams: chosen.map((x) => ({ _id: x._id, nameAr: x.nameAr })) });
};

// ---- employees ----

function employeeScopeFilter(req) {
    return P.scopeFilter(req.scope, req.user, { owner: 'user', team: 'team' });
}

exports.listEmployees = async (req, res) => {
    const { limit, page, skip } = paging(req.query, { defaultLimit: 100, maxLimit: 500 });
    const filter = { ...employeeScopeFilter(req) };
    if (req.query.status) filter.status = String(req.query.status);
    if (oid(req.query.team)) filter.team = oid(req.query.team);
    if (oid(req.query.department)) filter.department = oid(req.query.department);
    if (req.query.q) {
        const rx = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 60), 'i');
        filter.$and = [{ $or: [{ nameAr: rx }, { nameEn: rx }, { employeeNo: rx }, { jobTitle: rx }] }];
    }
    const [items, total] = await Promise.all([
        Employee.find(filter)
            .populate('user', 'email role status lastLoginAt twoFactor.enabled')
            .populate('team', 'nameAr nameEn')
            .populate('department', 'nameAr nameEn')
            .sort({ status: 1, nameAr: 1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        Employee.countDocuments(filter)
    ]);
    res.json({ items, total, page, limit });
};

async function loadInScope(req) {
    const emp = await Employee.findById(req.params.id)
        .populate('user', 'email role status lastLoginAt twoFactor.enabled')
        .populate('team', 'nameAr nameEn leader')
        .populate('department', 'nameAr nameEn')
        .populate('history.team', 'nameAr nameEn')
        .populate('history.department', 'nameAr nameEn')
        .populate('history.by', 'name');
    if (!emp) throw new HttpError(404, 'Not found.');
    const record = { user: emp.user && emp.user._id, team: emp.team && emp.team._id };
    if (!P.recordInScope(req.scope, req.user, record, { owner: 'user', team: 'team' })) throw new HttpError(404, 'Not found.');
    return emp;
}

exports.getEmployee = async (req, res) => {
    const item = await loadInScope(req);
    const user = item.user && (item.user._id || item.user);
    res.json({ item, open: await openWork(user), ...(P.isManagement(req.user.role) ? { owed: await moneyOpen(user) } : {}) });
};

// Money still open with an employee: commissions not paid to them, and advances not repaid by them
async function moneyOpen(userId) {
    const { CommissionLine } = require('../../models/commission');
    const { Advance } = require('../../models/payroll');
    const M = require('../../lib/money');
    const [lines, advances] = await Promise.all([
        CommissionLine.aggregate([{ $match: { beneficiary: userId, status: { $in: ['due', 'approved'] } } }, { $group: { _id: '$currency', amount: { $sum: '$amount' } } }]),
        Advance.aggregate([{ $match: { user: userId, status: 'active' } }, { $group: { _id: '$currency', amount: { $sum: { $subtract: ['$amount', '$repaid'] } } } }])
    ]);
    const list = (rows) => rows.map((r) => ({ currency: r._id, amount: M.round(r.amount, 3) })).filter((r) => r.amount);
    return { commissions: list(lines), advances: list(advances) };
}

// What an employee still has in their hands: it needs someone to receive it before they leave
async function openWork(userId) {
    const Customer = require('../../models/Customer');
    const Task = require('../../models/Task');
    const Enrollment = require('../../models/Enrollment');
    const Complaint = require('../../models/Complaint');
    const [customers, tasks, enrollments, complaints] = await Promise.all([
        Customer.countDocuments({ owner: userId, status: { $ne: 'merged' } }),
        Task.countDocuments({ assignee: userId, status: 'open' }),
        Enrollment.countDocuments({ owner: userId, status: { $in: ['active', 'on_hold'] } }),
        Complaint.countDocuments({ assignee: userId, status: { $in: ['open', 'in_progress'] } })
    ]);
    return { customers, tasks, enrollments, complaints, any: customers + tasks + enrollments + complaints > 0 };
}

function checkRoleAssignment(req, role, currentRole) {
    if (!P.ROLES.includes(role) || role === 'customer') throw new HttpError(400, 'دور غير صالح لموظف. / Not a staff role.');
    const touchesAdmin = ADMIN_ROLES.includes(role) || (currentRole && ADMIN_ROLES.includes(P.normalizeRole(currentRole)));
    if (touchesAdmin && req.user.role !== 'super_admin') {
        throw new HttpError(403, 'فقط رئيس مجلس الإدارة يمكنه منح أو سحب صلاحية رئيس مجلس الإدارة. / Only the chairman hands out the chairman role.');
    }
}

const SETUP_HOURS = 72;

// Creates the sign-in account and the HR file together. An existing customer account can be
// turned into a staff account by using its email. A new person gets an email with a link to choose
// their password (PLAN-V2 §6 #12): nobody ever sees or passes on a password. Without email set up,
// the link comes back once for the owner to send by hand.
exports.createEmployee = async (req, res) => {
    const email = str(req.body.email, 200).toLowerCase();
    const nameAr = str(req.body.nameAr);
    const role = String(req.body.role || 'employee');
    if (!nameAr || !EMAIL_PATTERN.test(email)) throw new HttpError(400, 'الاسم والبريد الإلكتروني مطلوبان. / Name and a valid email are required.');
    checkRoleAssignment(req, role);

    let user = await User.findOne({ email });
    if (user && (await Employee.exists({ user: user._id }))) throw new HttpError(409, 'هذا البريد مسجل لموظف بالفعل. / This email already belongs to an employee.', 'DUPLICATE');
    if (user) assertNotPrimaryOwner(user);
    if (user && P.isAdminRole(user.role) && req.user.role !== 'super_admin') throw new HttpError(403, 'Forbidden.');

    let setupToken = null;
    if (user) {
        user.role = role;
        user.status = 'active';
        user.tokenVersion = (user.tokenVersion || 0) + 1;
    } else {
        // an unusable random password until the person chooses theirs from the emailed link
        setupToken = crypto.randomBytes(32).toString('hex');
        user = new User({
            name: nameAr, email, phone: str(req.body.phone, 30), role,
            password: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10),
            resetPasswordToken: crypto.createHash('sha256').update(setupToken).digest('hex'),
            resetPasswordExpire: new Date(Date.now() + SETUP_HOURS * 3600e3)
        });
    }
    await user.save();

    const department = oid(req.body.department);
    const team = oid(req.body.team);
    const jobTitle = str(req.body.jobTitle, 120);
    const { number } = await nextNumber('employee');
    const emp = await Employee.create({
        user: user._id,
        employeeNo: number,
        nameAr,
        nameEn: str(req.body.nameEn),
        jobTitle,
        department,
        team,
        phone: str(req.body.phone, 30),
        hireDate: req.body.hireDate ? new Date(req.body.hireDate) : new Date(),
        history: [{ department, team, jobTitle, from: new Date(), by: req.user.id, reason: 'hired' }],
        createdBy: req.user.id
    });
    await audit.record(req, { action: 'employee.created', resource: 'employees', resourceId: emp._id, summary: `Employee ${emp.employeeNo} ${nameAr} (${role})`, meta: { email, role } });
    await require('../crm/service').tell(req, { team }, { type: 'employee', titleAr: `موظف جديد: ${nameAr}`, titleEn: `New employee: ${emp.nameEn || nameAr}`, bodyAr: [(P.ROLE_LABELS[role] || {}).ar, req.user.name].filter(Boolean).join(' · '), link: '/employees' }, { skip: [user._id] });
    let setup = {};
    if (setupToken) {
        const zones = require('../../lib/zones');
        const staffUrl = zones.urls(req).staff || process.env.SITE_URL || `${req.protocol}://${req.get('host')}`;
        const link = `${staffUrl}/pages/ar/reset-password.html?token=${setupToken}`;
        const sent = await require('../../lib/accountEmails').staffAccount(user, link, { role: (P.ROLE_LABELS[role] || {}).ar || '', loginUrl: `${staffUrl}/portal/` }).catch(() => null);
        const delivered = require('../../lib/mail').delivered(sent);
        setup = { emailed: delivered, setupLink: delivered ? undefined : link };
    }
    res.status(201).json({ item: emp, ...setup });
};

exports.updateEmployee = async (req, res) => {
    const emp = await loadInScope(req);
    assertVersion(emp, req.body.__v);
    const before = { nameAr: emp.nameAr, nameEn: emp.nameEn, jobTitle: emp.jobTitle, phone: emp.phone, department: String(emp.department?._id || ''), team: String(emp.team?._id || '') };

    if (req.body.nameAr !== undefined) emp.nameAr = str(req.body.nameAr) || emp.nameAr;
    if (req.body.nameEn !== undefined) emp.nameEn = str(req.body.nameEn);
    if (req.body.phone !== undefined) emp.phone = str(req.body.phone, 30);
    if (req.body.hireDate !== undefined) emp.hireDate = req.body.hireDate ? new Date(req.body.hireDate) : null;
    if (req.body.shift !== undefined) emp.shift = oid(req.body.shift);

    const next = {
        department: req.body.department !== undefined ? oid(req.body.department) : emp.department?._id || null,
        team: req.body.team !== undefined ? oid(req.body.team) : emp.team?._id || null,
        jobTitle: req.body.jobTitle !== undefined ? str(req.body.jobTitle, 120) : emp.jobTitle
    };
    const moved = String(next.department || '') !== before.department || String(next.team || '') !== before.team || next.jobTitle !== before.jobTitle;
    // Moving someone to another team needs teams.assign: everywhere (all), or within the actor's
    // department (both teams in it). The team id from the request is checked, never trusted.
    const teamChanged = String(next.team || '') !== before.team;
    if (teamChanged) {
        const scope = P.scopeFor(req.user.grants, 'teams.assign');
        const deptTeams = (req.user.departmentTeamIds || []).map(String);
        const inDept = scope === 'department' && (!before.team || deptTeams.includes(before.team)) && (!next.team || deptTeams.includes(String(next.team)));
        if (scope !== 'all' && !inDept) throw new HttpError(403, 'نقل الموظفين بين الفرق لرئيس مجلس الإدارة والمدير التنفيذي. / Only the chairman and the CEO move employees between teams.', 'FORBIDDEN');
        if (String(emp.user._id || emp.user) === String(req.user.id) && !P.isManagement(req.user.role)) throw new HttpError(403, 'لا يمكنك نقل نفسك. / You cannot move yourself.', 'SELF_APPROVAL');
        if (next.team) {
            const target = await Team.findById(next.team).select('active department');
            if (!target || !target.active) throw new HttpError(400, 'الفريق مش موجود أو موقوف. / The team does not exist or is inactive.');
            if (req.body.department === undefined) next.department = target.department || next.department;
        }
    }
    if (moved) {
        const now = new Date();
        const open = emp.history.find((h) => !h.to);
        if (open) open.to = now;
        emp.history.push({ ...next, from: now, by: req.user.id, reason: str(req.body.reason, 300) || 'updated' });
        emp.department = next.department;
        emp.team = next.team;
        emp.jobTitle = next.jobTitle;
    }

    // A role change needs the users.manage permission on top of editing the HR file
    if (req.body.role !== undefined) {
        const user = await User.findById(emp.user._id);
        if (req.body.role !== user.role) {
            if (P.scopeFor(req.user.grants, 'users.manage') !== 'all') throw new HttpError(403, 'Forbidden.');
            if (String(user._id) === String(req.user.id)) throw new HttpError(400, 'لا يمكنك تغيير دورك. / You cannot change your own role.');
            assertNotPrimaryOwner(user);
            checkRoleAssignment(req, req.body.role, user.role);
            const from = user.role;
            user.role = req.body.role;
            user.tokenVersion = (user.tokenVersion || 0) + 1;
            await user.save();
            await require('../../lib/teams').releaseTeams(user._id, P.normalizeRole(from), P.normalizeRole(user.role));
            await sessions.revokeAllSessions(user._id, { reason: 'role_changed' });
            await audit.record(req, { action: 'user.role_changed', resource: 'users', resourceId: user._id, summary: `Role of ${user.email}`, changes: { role: { from, to: user.role } } });
        }
    }

    await emp.save();
    if (teamChanged) await require('../../lib/teams').moveRecordsToTeam(emp.user._id || emp.user, next.team || null);
    if (teamChanged) {
        const { notify } = require('../crm/service');
        const newTeam = next.team ? await Team.findById(next.team).select('nameAr leader').lean() : null;
        await notify(emp.user._id || emp.user, { type: 'team.moved', titleAr: newTeam ? `اتنقلت لفريق ${newTeam.nameAr}` : 'اتشلت من فريقك', titleEn: newTeam ? `You moved to the team ${newTeam.nameAr}` : 'You were removed from your team', link: '/', dedupeKey: `moved:${emp._id}:${Date.now()}` });
        if (newTeam && newTeam.leader) await notify(newTeam.leader, { type: 'team.member_added', titleAr: `${emp.nameAr} انضم لفريقك`, titleEn: `${emp.nameAr} joined your team`, link: '/my-team', dedupeKey: `moved-in:${emp._id}:${Date.now()}` });
    }
    const after = { nameAr: emp.nameAr, nameEn: emp.nameEn, jobTitle: emp.jobTitle, phone: emp.phone, department: String(emp.department?._id || emp.department || ''), team: String(emp.team?._id || emp.team || '') };
    const changes = audit.diff(before, after);
    if (Object.keys(changes).length) {
        await audit.record(req, { action: moved ? 'employee.moved' : 'employee.updated', resource: 'employees', resourceId: emp._id, summary: `Employee ${emp.employeeNo}`, reason: str(req.body.reason, 300), changes });
    }
    res.json({ item: await Employee.findById(emp._id).populate('user', 'email role status').populate('team', 'nameAr nameEn').populate('department', 'nameAr nameEn') });
};

// Who receives an employee's work: someone else of the staff who still works here
async function receiver(id, from) {
    const target = id && (await User.findById(id).select('name status role'));
    if (!target || target.status === 'disabled' || !P.isStaffRole(target.role) || String(target._id) === String(from)) {
        throw new HttpError(400, 'اختر موظفاً نشطاً لاستلام العملاء. / Choose an active employee to receive the customers.', 'BAD_RECEIVER');
    }
    return target;
}

const movedText = (m) => `${m.customers} customers, ${m.tasks} tasks, ${m.enrollments} enrollments, ${m.complaints} complaints and ${m.certificates} certificates`;

// (24 Dec 2026) Everything an employee holds moves to another, and both keep working
exports.transferEmployeeData = async (req, res) => {
    const emp = await loadInScope(req);
    const from = emp.user._id;
    const target = await receiver(oid(req.body.transferTo), from);
    const reason = str(req.body.reason, 500) || `Moved from ${emp.nameAr}`;
    const moved = await transferAllFrom(req, { from, to: target._id, reason, summary: `Transferred from ${emp.nameAr} to ${target.name}` });
    await require('../crm/service').tell(req, { team: emp.team }, { type: 'employee', titleAr: `شغل ${emp.nameAr} اتنقل إلى ${target.name}`, titleEn: `${emp.nameAr}'s work moved to ${target.name}`, bodyAr: `${reason} · ${req.user.name}`, link: '/employees' }, { also: [from], skip: [target._id] });
    await audit.record(req, { action: 'employee.data_transferred', resource: 'employees', resourceId: emp._id, summary: `Employee ${emp.employeeNo} → ${target.name}: ${movedText(moved)}`, reason, meta: { from: String(from), to: String(target._id), ...moved } });
    res.json({ moved });
};

// (24 Dec 2026, the owner's request) An employee is deleted for good: the sign-in account and
// everything personal (email, phone, password, attendance, leave, reviews, targets). Their work moves
// to someone else first. Receipts, commissions, salary sheets and the audit log are the academy's
// accounts and are kept; for those the account record is emptied to a name only, which nobody can
// sign in with and no list shows. The same email can be used again for a new employee.
exports.deleteEmployee = async (req, res) => {
    const emp = await loadInScope(req);
    const user = emp.user && (await User.findById(emp.user._id));
    if (!user) throw new HttpError(404, 'Not found.');
    if (String(user._id) === String(req.user.id)) throw new HttpError(400, 'لا يمكنك حذف حسابك. / You cannot delete your own account.', 'SELF');
    assertNotPrimaryOwner(user);
    if (P.isAdminRole(user.role) && req.user.role !== 'super_admin') throw new HttpError(403, 'فقط رئيس مجلس الإدارة يمكنه حذف حساب رئيس مجلس إدارة. / Only a chairman deletes a chairman account.', 'OWNER_ONLY');
    if (str(req.body.confirm, 40).toUpperCase() !== emp.employeeNo.toUpperCase()) {
        throw new HttpError(400, `اكتب رقم الموظف ${emp.employeeNo} للتأكيد. / Type the employee number ${emp.employeeNo} to confirm.`, 'CONFIRM_REQUIRED');
    }
    const id = user._id;
    const to = oid(req.body.transferTo);
    if (!to && (await openWork(id)).any) throw new HttpError(400, 'لسه معاه عملاء أو شغل مفتوح. اختار مين يستلمهم. / They still have customers or open work. Choose who receives them.', 'TRANSFER_REQUIRED');
    const target = to ? await receiver(to, id) : null;
    const reason = str(req.body.reason, 500);

    // Signed out first, so nothing new is recorded in their name meanwhile
    user.status = 'disabled';
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    await sessions.revokeAllSessions(id, { reason: 'employee_deleted' });

    let moved = { customers: 0, tasks: 0, enrollments: 0, complaints: 0, certificates: 0 };
    if (target) {
        moved = await transferAllFrom(req, { from: id, to: target._id, reason: reason || `Employee deleted: ${emp.nameAr}`, summary: `Transferred from ${emp.nameAr} to ${target.name}` });
        await handOverSplits(req, id, target._id);
    }

    const now = new Date();
    const { AttendanceRecord, LeaveRequest } = require('../../models/attendance');
    await Promise.all([
        Team.updateMany({ leader: id, 'leaderHistory.0': { $exists: true } }, { $set: { leader: null, 'leaderHistory.$[h].to': now } }, { arrayFilters: [{ 'h.to': null }] }),
        Department.updateMany({ manager: id }, { $set: { manager: null } }),
        // the account may have started as a customer's: the customer's file stays, without a sign-in
        require('../../models/Customer').updateMany({ user: id }, { $set: { user: null } }),
        AttendanceRecord.deleteMany({ user: id }),
        LeaveRequest.deleteMany({ user: id }),
        require('../../models/PerformanceReview').deleteMany({ user: id }),
        require('../../models/Target').deleteMany({ user: id }),
        require('../../models/TeamJoinRequest').deleteMany({ user: id }),
        require('../../models/TeamInvitation').deleteMany({ user: id }),
        require('../../models/ProfileRequest').deleteMany({ user: id }),
        require('../../models/AccessRequest').updateMany({ requester: id, status: 'pending' }, { $set: { status: 'cancelled' } }),
        require('../../models/Notification').deleteMany({ user: id }),
        require('../../models/LoginAttempt').deleteMany({ user: id }),
        require('../../models/Session').deleteMany({ user: id })
    ]);
    await Team.updateMany({ leader: id }, { $set: { leader: null } });
    await Team.updateMany({ manager: id }, { $set: { manager: null } });
    const email = user.email;
    await User.updateOne({ _id: id }, {
        $set: {
            name: emp.nameAr, email: `deleted-${id}@deleted.invalid`, phone: '', whatsapp: '', status: 'disabled', deletedAt: now, extraGrants: [], enrolledCourses: [], emailVerifiedAt: null,
            password: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10), tempPasswordEnc: '', mustChangePassword: false,
            twoFactor: { enabled: false, secretEnc: '', pendingSecretEnc: '', lastStep: -1, recoveryCodes: [] }, mailbox: { address: '', mode: 'mailbox', passEnc: '', connectedAt: null }
        },
        $unset: { refCode: 1, resetPasswordToken: 1, resetPasswordExpire: 1, emailVerifyToken: 1, emailVerifyExpire: 1, lastLoginAt: 1 }
    });
    await Employee.deleteOne({ _id: emp._id });
    await require('../crm/service').tell(req, { team: emp.team }, { type: 'employee', titleAr: `اتحذف الموظف: ${emp.nameAr}`, titleEn: `Employee deleted: ${emp.nameEn || emp.nameAr}`, bodyAr: req.user.name, link: '/employees' }, { skip: [id] });
    await audit.record(req, { action: 'employee.deleted', resource: 'employees', resourceId: emp._id, summary: `Employee ${emp.employeeNo} ${emp.nameAr} (${email}) deleted for good${target ? `; to ${target.name}: ${movedText(moved)}` : ''}`, reason, meta: { user: String(id), to: target ? String(target._id) : null, ...moved } });
    res.json({ moved });
};

// Payments still to come on an enrollment they had a share in: the share goes to whoever took over
async function handOverSplits(req, from, to) {
    const { CommissionSplit } = require('../../models/commission');
    for (const s of await CommissionSplit.find({ 'beneficiaries.user': from })) {
        const old = s.beneficiaries.map((b) => ({ user: b.user, share: b.share }));
        const shares = new Map();
        for (const b of old) {
            const who = String(b.user) === String(from) ? String(to) : String(b.user);
            shares.set(who, (shares.get(who) || 0) + b.share);
        }
        s.history.push({ beneficiaries: old, reason: s.reason, setBy: s.setBy, at: new Date() });
        s.beneficiaries = [...shares].map(([user, share]) => ({ user, share }));
        s.setBy = req.user.id;
        await s.save();
    }
}

// An employee leaves: the account is disabled and signed out, and their customers and open tasks
// move to another employee. Nothing is deleted; history and ownership records stay.
exports.offboardEmployee = async (req, res) => {
    const emp = await loadInScope(req);
    if (emp.status === 'left') throw new HttpError(400, 'الموظف غير نشط بالفعل. / The employee already left.');
    const reason = str(req.body.reason, 500);
    if (!reason) throw new HttpError(400, 'السبب مطلوب. / A reason is required.', 'REASON_REQUIRED');
    const transferTo = oid(req.body.transferTo);
    if (String(emp.user._id) === String(req.user.id)) throw new HttpError(400, 'Forbidden.');

    const user = await User.findById(emp.user._id);
    assertNotPrimaryOwner(user);
    if (P.isAdminRole(user.role) && req.user.role !== 'super_admin') throw new HttpError(403, 'Forbidden.');

    // Nobody leaves with customers in their name: someone has to receive them
    if (!transferTo) {
        const open = await openWork(user._id);
        if (open.any) throw new HttpError(400, `معاه ${open.customers} عميل و${open.tasks} مهمة مفتوحة. اختار الموظف اللي هيستلمهم. / They still have ${open.customers} customers and ${open.tasks} open tasks. Choose who receives them.`, 'TRANSFER_REQUIRED');
    }
    let moved = { customers: 0, tasks: 0, enrollments: 0, complaints: 0 };
    if (transferTo) {
        const target = await receiver(transferTo, user._id);
        moved = await transferAllFrom(req, { from: user._id, to: target._id, reason: `Employee left: ${reason}` });
    }

    const now = new Date();
    const open = emp.history.find((h) => !h.to);
    if (open) open.to = now;
    emp.status = 'left';
    emp.leftAt = now;
    emp.leftReason = reason;
    await emp.save();
    user.status = 'disabled';
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    await sessions.revokeAllSessions(user._id, { reason: 'employee_left' });
    await Team.updateMany({ leader: user._id }, { $set: { leader: null } });
    await Team.updateMany({ manager: user._id }, { $set: { manager: null } });

    await require('../crm/service').tell(req, { team: emp.team }, { type: 'employee', titleAr: `${emp.nameAr} ساب الشغل`, titleEn: `${emp.nameEn || emp.nameAr} left`, bodyAr: `${reason} · ${req.user.name}`, link: '/employees' }, { skip: [user._id] });
    await audit.record(req, { action: 'employee.left', resource: 'employees', resourceId: emp._id, summary: `Employee ${emp.employeeNo} left; moved ${moved.customers} customers, ${moved.tasks} tasks, ${moved.enrollments} enrollments and ${moved.complaints} complaints`, reason, meta: { transferTo: transferTo && String(transferTo), ...moved } });
    res.json({ message: 'تم.', moved });
};

// Staff list for pickers (owner, assignee, transfer target): names only
exports.staffDirectory = async (req, res) => {
    const users = await User.find({ status: 'active', role: { $in: P.ROLES.filter((r) => r !== 'customer') } }).select('name role').sort({ name: 1 }).lean();
    const emps = await Employee.find({ user: { $in: users.map((u) => u._id) } }).select('user team nameAr nameEn').lean();
    const byUser = Object.fromEntries(emps.map((e) => [String(e.user), e]));
    res.json({
        items: users.map((u) => ({
            id: String(u._id),
            name: byUser[String(u._id)]?.nameAr || u.name,
            nameEn: byUser[String(u._id)]?.nameEn || '',
            role: u.role,
            team: byUser[String(u._id)]?.team || null
        }))
    });
};

// The signed-in person's own HR file: team, leader, department, job; nothing about others
exports.myFile = async (req, res) => {
    const emp = await Employee.findOne({ user: req.user.id }).select('employeeNo nameAr nameEn jobTitle team department phone hireDate status').populate('team', 'nameAr leader').populate('department', 'nameAr').lean();
    if (!emp) return res.json({ item: null });
    const leader = emp.team && emp.team.leader ? await User.findById(emp.team.leader).select('name').lean() : null;
    res.json({ item: { ...emp, team: emp.team ? { _id: emp.team._id, nameAr: emp.team.nameAr } : null, leader: leader ? leader.name : '', iAmLeader: !!(emp.team && String(emp.team.leader) === String(req.user.id)) } });
};
