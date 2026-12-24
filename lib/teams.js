const Employee = require('../models/Employee');
const Team = require('../models/Team');

// The teams someone runs: as their leader, or as the manager over several teams
const runBy = (userId) => ({ $or: [{ leader: userId }, { manager: userId }], active: true });

// Teams a user belongs to, leads or manages. Team-scoped permissions cover the records of these teams.
async function teamIdsFor(userId) {
    const [emp, led] = await Promise.all([
        Employee.findOne({ user: userId, status: 'active' }).select('team').lean(),
        Team.find(runBy(userId)).select('_id').lean()
    ]);
    const ids = new Set(led.map((t) => String(t._id)));
    if (emp && emp.team) ids.add(String(emp.team));
    return [...ids];
}

// The team a record should belong to when it is given to this owner
async function teamOf(userId) {
    if (!userId) return null;
    const emp = await Employee.findOne({ user: userId }).select('team').lean();
    return emp && emp.team ? emp.team : null;
}

// Every team of the departments this user works in (their own team's department, and the
// departments of the teams they lead): the "department" scope covers these teams
async function departmentTeamIdsFor(userId) {
    const Team = require('../models/Team');
    const [emp, led] = await Promise.all([
        Employee.findOne({ user: userId, status: 'active' }).select('team department').populate('team', 'department').lean(),
        Team.find(runBy(userId)).select('department').lean()
    ]);
    const deps = new Set(led.map((t) => String(t.department || '')).filter(Boolean));
    if (emp && emp.department) deps.add(String(emp.department));
    if (emp && emp.team && emp.team.department) deps.add(String(emp.team.department));
    if (!deps.size) return teamIdsFor(userId);
    const teams = await Team.find({ department: { $in: [...deps] }, active: true }).select('_id').lean();
    const ids = new Set(teams.map((t) => String(t._id)));
    for (const t of await teamIdsFor(userId)) ids.add(t);
    return [...ids];
}

// When an employee changes team, the customers, enrollments and certificates they hold go with
// them, so the new team leader sees them and the old one no longer does
async function moveRecordsToTeam(userId, teamId) {
    if (!userId) return;
    const Customer = require('../models/Customer');
    const Enrollment = require('../models/Enrollment');
    const Certificate = require('../models/Certificate');
    const set = { $set: { team: teamId || null } };
    await Promise.all([
        Customer.updateMany({ owner: userId }, set),
        Enrollment.updateMany({ owner: userId }, set),
        Certificate.updateMany({ owner: userId }, set)
    ]);
}

// Someone whose role changed no longer runs the teams the old role gave them
async function releaseTeams(userId, before, role) {
    if (before === role) return;
    if (before === 'team_leader') await Team.updateMany({ leader: userId }, { $set: { leader: null } });
    if (before === 'team_manager') await Team.updateMany({ manager: userId }, { $set: { manager: null } });
}

module.exports = { runBy, releaseTeams, teamIdsFor, teamOf, departmentTeamIdsFor, moveRecordsToTeam };
