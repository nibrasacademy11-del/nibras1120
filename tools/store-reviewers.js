// Accounts for the people at App Store and Google Play who try the app before it is published. They need
// to see both sides of the app, so this makes:
//   1. a trainee with one enrollment, one group and one coming lecture
//   2. a classmate with no usable password, whose message the reviewer can report or hide
//   3. a marketer (the lowest position) whose only customer is that trainee: no real customer is visible
//
//   node tools/store-reviewers.js                      shows what it would do and writes nothing
//   node tools/store-reviewers.js --apply              makes them (again: new passwords, nothing doubled)
//   node tools/store-reviewers.js --off --apply        after the app is approved: closes the three accounts
//   add --production for the real database (.env); without it MONGO_URI or .env.development is used
//
// The passwords are written to .secrets/store-reviewers.txt only (never on the screen, never in git).
// Nothing here is money: no charge, payment or certificate is made, so no report of income changes.

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const root = path.join(__dirname, '..');
const devEnv = path.join(root, '.env.development');
const production = process.argv.includes('--production');
// The real database is opened only when --production is written, even for a look
if (production) require('dotenv').config({ path: path.join(root, '.env'), quiet: true, override: true });
else if (!process.env.MONGO_URI && fs.existsSync(devEnv)) require('dotenv').config({ path: devEnv, quiet: true });
if (!process.env.MONGO_URI) { console.error('No practice database is set. Add --production for the real one.'); process.exit(1); }

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Session = require('../models/Session');
const Employee = require('../models/Employee');
const Customer = require('../models/Customer');
const Course = require('../models/Course');
const Cohort = require('../models/Cohort');
const Lecture = require('../models/Lecture');
const GroupMessage = require('../models/GroupMessage');
const Enrollment = require('../models/Enrollment');
const { nextNumber } = require('../lib/sequence');
const { ingestUser } = require('../modules/crm/intake');
const { addMember } = require('../modules/learning/groups');
const { createEnrollment } = require('../modules/learning/enrollmentController');
const audit = require('../lib/audit');

const PEOPLE = {
    trainee: { email: 'review.trainee@nibras-ac.com', name: 'متدرب مراجعة التطبيق', role: 'student' },
    classmate: { email: 'review.classmate@nibras-ac.com', name: 'زميل مراجعة التطبيق', role: 'student' },
    team: { email: 'review.team@nibras-ac.com', name: 'موظف مراجعة التطبيق', role: 'employee' }
};
const GROUP = { nameAr: 'مجموعة مراجعة التطبيق', nameEn: 'App review group' };
const OUT = path.join(root, '.secrets', 'store-reviewers.txt');

const password = () => `Nb-${crypto.randomBytes(9).toString('base64url')}7`;

async function account(p, pass) {
    const found = await User.findOne({ email: p.email });
    // Only an account this tool made is touched: same email and same name and role
    if (found && (found.name !== p.name || found.role !== p.role)) throw new Error(`${p.email} belongs to another account (${found.role}). Nothing was changed for it.`);
    const u = found || new User({ email: p.email, name: p.name, role: p.role, emailVerifiedAt: new Date() });
    u.password = await bcrypt.hash(pass || crypto.randomBytes(32).toString('hex'), 10);
    u.status = 'active';
    if (found) u.tokenVersion = (u.tokenVersion || 0) + 1;
    await u.save();
    return u;
}

async function off(apply) {
    const users = await User.find({ email: { $in: Object.values(PEOPLE).map((p) => p.email) } });
    const mine = users.filter((u) => Object.values(PEOPLE).some((p) => p.email === u.email && p.name === u.name));
    console.log(mine.length ? `${apply ? 'Closing' : 'Would close'}: ${mine.map((u) => u.email).join(', ')}` : 'There are no reviewer accounts.');
    if (!apply || !mine.length) return;
    const ids = mine.map((u) => u._id);
    await User.updateMany({ _id: { $in: ids } }, { $set: { status: 'disabled' }, $inc: { tokenVersion: 1 } });
    await Session.deleteMany({ user: { $in: ids } });
    await Employee.updateMany({ user: { $in: ids } }, { $set: { status: 'left', leftAt: new Date(), leftReason: 'App review finished' } });
    await Cohort.updateMany({ nameAr: GROUP.nameAr }, { $set: { status: 'finished' } });
    console.log('Done. Run with --apply before the next version to open them again.');
}

async function main() {
    const apply = process.argv.includes('--apply');
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    console.log(`Database: ${mongoose.connection.host}/${mongoose.connection.name}${apply ? '' : '  (nothing is written without --apply)'}`);
    if (process.argv.includes('--off')) return off(apply);

    const owner = await User.findOne({ role: 'super_admin', status: 'active' }).sort({ isPrimaryOwner: -1, createdAt: 1 });
    if (!owner) throw new Error('No owner account found.');
    const program = await Course.findOne({ type: 'course', status: { $ne: 'hidden' } }).sort({ createdAt: 1 }).select('titleAr titleEn modulesRequired');
    if (!program) throw new Error('No visible course found.');
    const there = await User.find({ email: { $in: Object.values(PEOPLE).map((p) => p.email) } }).select('email status').lean();
    for (const p of Object.values(PEOPLE)) { const h = there.find((x) => x.email === p.email); console.log(`  ${p.role.padEnd(9)} ${p.email}: ${h ? `there (${h.status}), gets a new password` : 'new'}`); }
    console.log(`  course: ${program.titleEn || program.titleAr}`);
    if (!apply) return;

    const req = { user: { id: owner._id, _id: owner._id, name: owner.name, role: owner.role }, headers: {}, get: () => '', ip: '' };
    const pass = { trainee: password(), team: password() };

    const team = await account(PEOPLE.team, pass.team);
    let emp = await Employee.findOne({ user: team._id });
    if (!emp) {
        let number;
        do { number = (await nextNumber('employee')).number; } while (await Employee.exists({ employeeNo: number }));
        emp = await Employee.create({ user: team._id, employeeNo: number, nameAr: team.name, nameEn: 'App reviewer', jobTitle: 'حساب مراجعة التطبيق', hireDate: new Date(), history: [{ from: new Date(), by: owner._id, reason: 'app review' }], createdBy: owner._id });
    } else if (emp.status !== 'active') { emp.status = 'active'; emp.leftAt = null; emp.leftReason = ''; await emp.save(); }

    let group = await Cohort.findOne({ nameAr: GROUP.nameAr });
    if (!group) group = new Cohort({ ...GROUP, program: program._id, schedule: 'مجموعة تجريبية', instructor: 'أكاديمية نبراس', notes: 'Made by tools/store-reviewers.js for the app stores' });
    group.status = 'running'; group.startDate = group.startDate || new Date();   // not «open»: a real purchase must never be put in it
    await group.save();
    const course = await Course.findById(group.program).select('titleAr titleEn modulesRequired');

    // The enrollment's welcome email is not sent: nobody reads these addresses
    require('../lib/customerEmails').enrolled = async () => null;
    const files = {};
    for (const k of ['trainee', 'classmate']) {
        const u = await account(PEOPLE[k], pass[k]);
        const { customer } = await ingestUser(u);
        const file = await Customer.findById(customer._id);
        if (String(file.owner || '') !== String(team._id)) { file.owner = team._id; await file.save(); }
        let e = await Enrollment.findOne({ customer: file._id, program: course._id });
        if (!e) e = await createEnrollment(req, { customer: file, program: course, cohort: group, owner: team._id, notes: 'App review' });
        await addMember({ cohort: group, customer: file, enrollment: e._id, by: owner._id });
        files[k] = { user: u, file };
    }

    // One lecture always ahead. The reminders are marked as sent, so no email goes to these addresses.
    const startsAt = new Date(Date.now() + 14 * 86400e3); startsAt.setMinutes(0, 0, 0);
    await Lecture.findOneAndUpdate({ cohort: group._id, titleEn: 'Sample lecture' }, { $set: { startsAt, status: 'scheduled', remindedAt: new Date(), remindedSoonAt: new Date() }, $setOnInsert: { program: course._id, titleAr: 'محاضرة تجريبية', durationMin: 60, createdBy: owner._id } }, { upsert: true });

    if (!(await GroupMessage.exists({ cohort: group._id }))) {
        await GroupMessage.create({ cohort: group._id, author: owner._id, authorName: 'أكاديمية نبراس', staff: true, text: 'أهلاً بكم في المجموعة. هنا نشارك مواعيد المحاضرات والملفات.' });
        await GroupMessage.create({ cohort: group._id, author: files.classmate.user._id, authorName: 'زميل المراجعة', text: 'شكراً لكم. متى تبدأ المحاضرة الأولى؟' });
    }

    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, `App review accounts (${new Date().toISOString().slice(0, 10)})\n\nTrainee: sign in from «تسجيل الدخول»\n  ${PEOPLE.trainee.email}\n  ${pass.trainee}\n\nTeam: sign in from «دخول فريق نبراس»\n  ${PEOPLE.team.email}\n  ${pass.team}\n`, { mode: 0o600 });
    await audit.record(req, { action: 'account.review_accounts', resource: 'users', resourceId: files.trainee.user._id, summary: 'App store reviewer accounts made or renewed' });
    console.log(`Done. The passwords are in ${path.relative(root, OUT)}`);
}

main().then(() => mongoose.disconnect()).catch(async (err) => { console.error(err.message); await mongoose.disconnect(); process.exit(1); });
