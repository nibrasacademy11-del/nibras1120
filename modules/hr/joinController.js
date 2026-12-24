// A team leader adds an employee who is already on the staff but in no team (24 Nov 2026).
// The leader searches those people by name or phone while typing, sends a request, and the
// employee accepts or rejects it from the portal. Nothing moves until the employee accepts, and
// the server checks everything again at that moment (still in no team, the team still active).
// (12 Dec 2026) Whoever may move employees everywhere (teams.assign: the owner and the general
// manager) adds or moves anyone at once, from another team too, with no request to accept.
const mongoose = require('mongoose');
const JoinRequest = require('../../models/TeamJoinRequest');
const Team = require('../../models/Team');
const { runBy } = require('../../lib/teams');
const Employee = require('../../models/Employee');
const P = require('../../lib/permissions');
const audit = require('../../lib/audit');
const F = require('../../lib/fuzzySearch');
const { HttpError } = require('../../lib/http');
const { notify } = require('../crm/service');

const DAYS = 7;
const oid = (v) => (mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(String(v)) : null);
const str = (v, max = 160) => String(v ?? '').trim().slice(0, max);

// The teams this person may add people to: the ones they lead (team scope), or more for HR / the owner
async function addableTeams(req) {
    const scope = P.scopeFor(req.user.grants, 'teams.invite');
    if (scope === 'all') return Team.find({ active: true }).select('nameAr leader department').lean();
    if (scope === 'department') return Team.find({ active: true, _id: { $in: (req.user.departmentTeamIds || []).map(oid) } }).select('nameAr leader department').lean();
    if (scope === 'team') return Team.find(runBy(oid(req.user.id))).select('nameAr leader department').lean();
    return [];
}

// Moves people at once, between any teams
const movesDirectly = (req) => P.scopeFor(req.user.grants, 'teams.assign') === 'all';

// Puts an employee in a team: the file's history, their customers and enrollments, and any open request
async function placeInTeam(emp, team, by, reason) {
    const now = new Date();
    const openRow = emp.history.find((h) => !h.to);
    if (openRow) openRow.to = now;
    emp.history.push({ team: team._id, department: team.department || emp.department || null, jobTitle: emp.jobTitle, from: now, by, reason });
    emp.team = team._id;
    if (team.department) emp.department = team.department;
    await emp.save();
    await require('../../lib/teams').moveRecordsToTeam(emp.user._id || emp.user, team._id);
}

// Requests past their date stop being open
async function expireOld() {
    await JoinRequest.updateMany({ status: 'pending', expiresAt: { $lt: new Date() } }, { $set: { status: 'expired', decidedAt: new Date() } });
}
exports.expireOld = expireOld;

// The staff who are in no team, as long as they may be added by a team leader: active, signed in
// as staff, not an owner, and not the one asking
// (people who move employees directly find everyone, with the team they are in now)
async function candidates(req) {
    const filter = { status: 'active', ...(movesDirectly(req) ? {} : { team: null }) };
    const emps = await Employee.find(filter).select('user employeeNo nameAr nameEn jobTitle phone team').populate('user', 'role status').populate('team', 'nameAr').lean();
    return emps.filter((e) => e.user && e.user.status === 'active' && P.isStaffRole(e.user.role) && e.user.role !== 'super_admin' && (movesDirectly(req) || e.user.role !== 'team_manager') && String(e.user._id) !== String(req.user.id));
}

// Search while typing: two letters or digits and up; by name (Arabic or English, any order, the
// usual spellings) or by phone (a part of it, with or without the leading zero / country code)
exports.available = async (req, res) => {
    if (!(await addableTeams(req)).length) throw new HttpError(403, 'Forbidden.');
    const q = str(req.query.q, 60);
    if (F.normText(q).replace(/\s/g, '').length < 2) return res.json({ items: [] });
    await expireOld();
    const people = await candidates(req);
    const open = await JoinRequest.find({ status: 'pending', employee: { $in: people.map((e) => e._id) } }).populate('team', 'nameAr').lean();
    const ranked = people.map((e) => {
        const qText = F.normText(q);
        const qDigits = F.digitsOf(q);
        let score = Math.max(F.scoreName(qText, F.normText(e.nameAr)), F.scoreName(qText, F.normText(e.nameEn)));
        if (qDigits.length >= 3 && e.phone) {
            const p = F.digitsOf(e.phone);
            score = Math.max(score, F.scoreNumber(qDigits, p), F.scoreNumber(qDigits.replace(/^0+/, ''), p.replace(/^0+/, '')));
        }
        if (String(e.employeeNo || '').toUpperCase() === q.toUpperCase()) score = 100;
        return { e, score };
    }).filter((r) => r.score >= 55).sort((a, b) => b.score - a.score).slice(0, 15);
    res.json({
        direct: movesDirectly(req),
        items: ranked.map(({ e, score }) => {
            const req0 = open.find((o) => String(o.employee) === String(e._id));
            const digits = F.digitsOf(e.phone);
            return {
                employee: e._id, employeeNo: e.employeeNo, name: e.nameAr, nameEn: e.nameEn, jobTitle: e.jobTitle,
                // the last digits only: enough to tell two people apart, not their number
                phoneEnd: digits.length >= 4 ? digits.slice(-3) : '',
                close: score < 75,
                team: e.team ? { _id: e.team._id, nameAr: e.team.nameAr } : null,
                pending: req0 ? { team: req0.team ? req0.team.nameAr : '' } : null
            };
        })
    });
};

exports.create = async (req, res) => {
    const teams = await addableTeams(req);
    const wanted = oid(req.body.team);
    const team = wanted ? teams.find((t) => String(t._id) === String(wanted)) : teams.length === 1 ? teams[0] : null;
    if (!team) throw new HttpError(403, 'مش مسموحلك تضيف لفريق ده. / You may not add people to this team.', 'FORBIDDEN');
    const emp = await Employee.findById(oid(req.body.employee)).select('user employeeNo nameAr jobTitle team department history status').populate('user', 'role status');
    if (!emp || emp.status !== 'active' || !emp.user || emp.user.status !== 'active' || !P.isStaffRole(emp.user.role) || emp.user.role === 'super_admin') {
        throw new HttpError(404, 'الموظف مش موجود. / Employee not found.');
    }
    if (String(emp.user._id) === String(req.user.id)) throw new HttpError(400, 'Forbidden.');
    if (movesDirectly(req)) {
        const from = emp.team ? String(emp.team) : null;
        if (from === String(team._id)) throw new HttpError(409, 'الموظف ده في الفريق ده بالفعل. / This employee is already in this team.', 'SAME_TEAM');
        await placeInTeam(emp, team, req.user.id, str(req.body.note, 300) || 'added to the team');
        await JoinRequest.updateMany({ employee: emp._id, status: 'pending' }, { $set: { status: 'void', decidedAt: new Date() } });
        await audit.record(req, { action: 'employee.moved', resource: 'employees', resourceId: emp._id, summary: `Employee ${emp.employeeNo}`, changes: { team: { from, to: String(team._id) } } });
        await notify(emp.user._id, { type: 'team.moved', titleAr: `اتنقلت لفريق ${team.nameAr}`, titleEn: `You moved to the team ${team.nameAr}`, link: '/', dedupeKey: `moved:${emp._id}:${Date.now()}` });
        if (team.leader && String(team.leader) !== String(emp.user._id)) await notify(team.leader, { type: 'team.member_added', titleAr: `${emp.nameAr} انضم لفريقك`, titleEn: `${emp.nameAr} joined your team`, link: '/my-team', dedupeKey: `moved-in:${emp._id}:${Date.now()}` });
        return res.status(201).json({ moved: true, employee: emp._id, team: team._id });
    }
    if (emp.team) throw new HttpError(409, 'الموظف ده في فريق بالفعل. نقله بين الفرق بيكون من رئيس مجلس الإدارة أو المدير التنفيذي. / This employee is already in a team.', 'IN_A_TEAM');
    await expireOld();
    const open = await JoinRequest.findOne({ employee: emp._id, status: 'pending' }).populate('team', 'nameAr').lean();
    if (open) throw new HttpError(409, `فيه طلب مفتوح للموظف ده بالفعل (${open.team ? open.team.nameAr : ''}). / There is already an open request for this employee.`, 'DUPLICATE');
    const jr = await JoinRequest.create({ team: team._id, employee: emp._id, user: emp.user._id, invitedBy: req.user.id, expiresAt: new Date(Date.now() + DAYS * 864e5), note: str(req.body.note, 300) });
    await notify(emp.user._id, { type: 'team.join_request', titleAr: `${req.user.name} عايزك تنضم لفريق ${team.nameAr}`, titleEn: `${req.user.name} asks you to join the team ${team.nameAr}`, bodyAr: 'وافق أو ارفض من صفحتك الرئيسية', bodyEn: 'Accept or reject it from your home page', link: '/', dedupeKey: `join:${jr._id}` });
    await audit.record(req, { action: 'team.join_requested', resource: 'teams', resourceId: team._id, summary: `Asked ${emp.nameAr} (${emp.employeeNo}) to join ${team.nameAr}`, meta: { request: String(jr._id), employee: String(emp._id) } });
    res.status(201).json({ item: jr });
};

// The requests this person sent (or, for HR / the owner, all), newest first
exports.list = async (req, res) => {
    await expireOld();
    const scope = P.scopeFor(req.user.grants, 'teams.invite');
    const filter = scope === 'all' ? {} : scope === 'department'
        ? { team: { $in: (req.user.departmentTeamIds || []).map(oid) } }
        : { $or: [{ invitedBy: oid(req.user.id) }, { team: { $in: (await addableTeams(req)).map((t) => t._id) } }] };
    const items = await JoinRequest.find(filter).sort({ createdAt: -1 }).limit(50)
        .populate('team', 'nameAr').populate('employee', 'nameAr employeeNo jobTitle').populate('invitedBy', 'name').lean();
    res.json({ items });
};

exports.cancel = async (req, res) => {
    const jr = await JoinRequest.findById(oid(req.params.id));
    if (!jr) throw new HttpError(404, 'Not found.');
    const mayAct = String(jr.invitedBy) === String(req.user.id) || (await addableTeams(req)).some((t) => String(t._id) === String(jr.team));
    if (!mayAct) throw new HttpError(404, 'Not found.');
    if (jr.status !== 'pending') throw new HttpError(400, 'الطلب مش مفتوح. / The request is not open.');
    jr.status = 'cancelled';
    jr.decidedAt = new Date();
    await jr.save();
    await audit.record(req, { action: 'team.join_cancelled', resource: 'teams', resourceId: jr.team, summary: 'Join request cancelled', meta: { request: String(jr._id) } });
    res.json({ item: jr });
};

// ---- the employee's side ----
exports.mine = async (req, res) => {
    await expireOld();
    const items = await JoinRequest.find({ user: oid(req.user.id), status: 'pending' }).sort({ createdAt: -1 })
        .populate({ path: 'team', select: 'nameAr leader', populate: { path: 'leader', select: 'name' } }).populate('invitedBy', 'name').lean();
    res.json({ items: items.map((j) => ({ _id: j._id, team: j.team ? j.team.nameAr : '', leader: j.team && j.team.leader ? j.team.leader.name : '', invitedBy: j.invitedBy ? j.invitedBy.name : '', note: j.note, expiresAt: j.expiresAt, createdAt: j.createdAt })) });
};

async function answer(req, accept) {
    await expireOld();
    const jr = await JoinRequest.findOne({ _id: oid(req.params.id), user: oid(req.user.id) });
    if (!jr) throw new HttpError(404, 'Not found.');
    if (jr.status !== 'pending') throw new HttpError(400, 'الطلب ده مبقاش مفتوح. / This request is no longer open.', 'NOT_OPEN');
    const team = await Team.findById(jr.team).select('nameAr leader department active');
    const emp = await Employee.findById(jr.employee);
    if (accept) {
        if (!team || !team.active) throw new HttpError(400, 'الفريق ده مبقاش موجود. / The team no longer exists.');
        if (!emp || emp.status !== 'active' || String(emp.user) !== String(req.user.id)) throw new HttpError(404, 'Not found.');
        if (emp.team) {
            jr.status = 'void';
            jr.decidedAt = new Date();
            await jr.save();
            throw new HttpError(409, 'إنت في فريق بالفعل. / You are already in a team.', 'IN_A_TEAM');
        }
        const now = new Date();
        await placeInTeam(emp, team, jr.invitedBy, 'join request accepted');
        // any other open request for this person ends here
        await JoinRequest.updateMany({ employee: emp._id, status: 'pending', _id: { $ne: jr._id } }, { $set: { status: 'void', decidedAt: now } });
    }
    jr.status = accept ? 'accepted' : 'rejected';
    jr.decidedAt = new Date();
    await jr.save();
    const name = emp ? emp.nameAr : req.user.name;
    await audit.record(req, { action: accept ? 'team.join_accepted' : 'team.join_rejected', resource: 'teams', resourceId: jr.team, summary: `${name} ${accept ? 'joined' : 'did not join'} ${team ? team.nameAr : ''}`, meta: { request: String(jr._id) } });
    for (const to of new Set([String(jr.invitedBy), String((team && team.leader) || '')].filter(Boolean))) {
        await notify(to, accept
            ? { type: 'team.member_added', titleAr: `${name} انضم لفريقك`, titleEn: `${name} joined your team`, link: '/my-team', dedupeKey: `join-ok:${jr._id}:${to}` }
            : { type: 'team.join_rejected', titleAr: `${name} رفض الانضمام للفريق`, titleEn: `${name} did not accept to join the team`, link: '/my-team', dedupeKey: `join-no:${jr._id}:${to}` });
    }
    return jr;
}
exports.accept = async (req, res) => res.json({ item: await answer(req, true) });
exports.reject = async (req, res) => res.json({ item: await answer(req, false) });
