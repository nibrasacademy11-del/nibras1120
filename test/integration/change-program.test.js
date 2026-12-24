// (24 Dec 2026) A customer enrolled in the wrong program: the team leader, the general manager and
// the owner choose the right one. Runs only with TEST_MONGO_URI pointing at a TEST database.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const TEST_URI = process.env.TEST_MONGO_URI;
function liveUri() {
    try {
        const m = fs.readFileSync(path.join(__dirname, '..', '..', '.env'), 'utf8').match(/^MONGO_URI=(.*)$/m);
        return m ? m[1].trim() : '';
    } catch {
        return '';
    }
}
const skip = !TEST_URI ? 'TEST_MONGO_URI is not set' : TEST_URI === liveUri() ? 'TEST_MONGO_URI is the live database: refusing to run' : false;

test('a wrong program put right', { skip }, async (t) => {
    process.env.MONGO_URI = TEST_URI;
    process.env.JWT_SECRET = 'integration-' + Math.random();
    process.env.EMAIL_USER = '';
    process.env.EMAIL_PASS = '';
    process.env.ADMIN_EMAIL = '';
    process.env.ADMIN_PASSWORD = '';
    const mongoose = require('mongoose');
    const bcrypt = require('bcryptjs');
    const app = require('../../server.js');
    const User = require('../../models/User');
    const Team = require('../../models/Team');
    const Employee = require('../../models/Employee');
    const AuditLog = require('../../models/AuditLog');
    const F = require('../../models/finance');
    const { CommissionLine } = require('../../models/commission');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const mk = (role, n = '') => User.create({ name: `${role}${n} ${tag}`, email: `cp-${role}${n}-${tag}@test.local`, password: hash, role });
    const [gm, leader, emp, emp2, cs] = [await mk('assistant'), await mk('team_leader'), await mk('employee'), await mk('employee', '2'), await mk('customer_service')];
    const team = await Team.create({ nameAr: `فريق ${tag}`, leader: leader._id });
    for (const [i, u] of [emp, leader, emp2].entries()) await Employee.create({ user: u._id, employeeNo: `CP-${tag}-${i}`, nameAr: u.name, team: team._id });

    const client = () => {
        const jar = {};
        return async (method, url, body) => {
            const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') }, body: body ? JSON.stringify(body) : undefined });
            for (const c of res.headers.getSetCookie()) {
                const [pair] = c.split(';');
                const [k, v] = pair.split('=');
                if (v === '') delete jar[k];
                else jar[k] = v;
            }
            let data = null;
            try { data = await res.json(); } catch { data = null; }
            return { status: res.status, data };
        };
    };
    const login = async (u) => {
        const c = client();
        assert.equal((await c('POST', '/api/auth/login', { email: u.email, password: pw })).status, 200);
        return c;
    };

    const Course = require('../../models/Course');
    const ProgramModule = require('../../models/ProgramModule');
    const Cohort = require('../../models/Cohort');
    const CohortMember = require('../../models/CohortMember');
    const Certificate = require('../../models/Certificate');
    const Enrollment = require('../../models/Enrollment');
    const Customer = require('../../models/Customer');
    const Notification = require('../../models/Notification');

    try {
        const [g, tl, e, other, s] = [await login(gm), await login(leader), await login(emp), await login(emp2), await login(cs)];
        const outsider = await mk('team_leader', '2');
        await Team.create({ nameAr: `فريق تاني ${tag}`, leader: outsider._id });
        const tl2 = await login(outsider);

        const program = async (titleAr, extra = {}) => {
            const p = await Course.collection.insertOne({ titleAr: `${titleAr} ${tag}`, titleEn: `${titleAr} en`, slug: `${tag}-${Math.random().toString(36).slice(2)}`, type: 'master', specialty: 'x', status: 'published', modulesRequired: 0, ...extra });
            return Course.findById(p.insertedId);
        };
        const wrong = await program('ماجستير خطأ');
        const right = await program('ماجستير صحيح', { modulesRequired: 1 });
        const empty = await program('دورة', { pdfPrice: 800 });
        for (const [p, n] of [[wrong, 3], [right, 2]]) for (let k = 1; k <= n; k++) await ProgramModule.create({ program: p._id, order: k, titleAr: `محور ${k} ${p.titleAr}` });
        const oldGroup = await Cohort.create({ program: wrong._id, nameAr: 'مجموعة قديمة', status: 'open' });
        const newGroup = await Cohort.create({ program: right._id, nameAr: 'مجموعة جديدة', status: 'open' });

        let n = 0;
        const enrolled = async () => {
            n += 1;
            const c = await Customer.create({ customerNo: `CP-${tag}-${n}`, internalId: `cp-${tag}-${n}`, nameAr: 'عميل تجربة', status: 'lead', owner: emp._id, team: team._id, contact: { phone: `010${String(Date.now()).slice(-6)}${n}0` } });
            const r = await e('POST', '/api/v2/enrollments', { customer: c._id, program: wrong._id });
            assert.equal(r.status, 201, JSON.stringify(r.data));
            return { c, x: r.data.item };
        };
        const change = (who, x, body) => who('POST', `/api/v2/enrollments/${x._id}/program`, { __v: x.__v, program: right._id, ...body });

        await t.test('the team leader puts it right: modules, group and charge text follow, the money and the rest stay', async () => {
            const { c, x } = await enrolled();
            assert.equal(String(x.cohort._id), String(oldGroup._id));
            const ch = (await e('POST', '/api/v2/charges', { customer: c._id, enrollment: x._id, description: `رسوم ${wrong.titleAr}`, currency: 'SAR', listAmount: 4000 })).data.item;
            const seen = (await tl('GET', `/api/v2/enrollments/${x._id}`)).data.item;
            assert.equal(seen.permissions.canChangeProgram, true);
            const r = await change(tl, x, { reason: 'اتسجل غلط' });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            const it = r.data.item;
            assert.equal(String(it.program), String(right._id));
            assert.equal(it.programTitleAr, right.titleAr);
            assert.equal(it.enrollmentNo, x.enrollmentNo);
            assert.equal(it.enrolledAt, x.enrolledAt);
            assert.equal(String(it.owner._id), String(emp._id));
            assert.equal(it.modules.length, 2);
            assert.ok(it.modules.every((m) => m.status === 'not_started' && m.titleAr.includes(right.titleAr)));
            assert.equal(it.modulesRequired, 1);
            assert.equal(String(it.cohort._id), String(newGroup._id));
            assert.deepEqual(r.data.charges, [{ chargeNo: ch.chargeNo, amount: 4000, currency: 'SAR' }]);
            const after = await F.Charge.findById(ch._id).lean();
            assert.equal(after.description, `رسوم ${right.titleAr}`);
            assert.equal(after.netAmount, 4000);
            const groups = await CohortMember.find({ customer: c._id }).lean();
            assert.deepEqual(groups.filter((m) => m.status === 'active').map((m) => String(m.cohort)), [String(newGroup._id)]);
            const log = await AuditLog.findOne({ action: 'enrollment.program_changed', resourceId: x._id }).lean();
            assert.ok(log && log.summary.includes(wrong.titleAr) && log.summary.includes(right.titleAr));
            assert.equal(await Notification.countDocuments({ user: emp._id, type: 'enrollment_program_changed', link: `/enrollments/${x._id}` }), 1);
            assert.equal((await change(tl, x, { program: wrong._id })).status, 409, 'an old copy of the page is refused');
        });

        await t.test('the general manager too; employees, customer service and other teams cannot', async () => {
            const { x } = await enrolled();
            for (const [who, codes] of [[e, [403]], [other, [403]], [s, [403]], [tl2, [403, 404]]]) assert.ok(codes.includes((await change(who, x)).status));
            assert.equal((await e('GET', `/api/v2/enrollments/${x._id}`)).data.item.permissions.canChangeProgram, false);
            assert.equal(String((await Enrollment.findById(x._id)).program), String(wrong._id));
            assert.equal((await change(g, x)).status, 200);
        });

        await t.test('progress is only reset when agreed; an issued certificate stops it; no doubles', async () => {
            const { c, x } = await enrolled();
            await Enrollment.updateOne({ _id: x._id }, { $set: { 'modules.0.status': 'in_progress' } });
            assert.equal((await change(tl, x)).data.code, 'HAS_PROGRESS');
            const cert = await Certificate.create({ cert_num: `CP-${tag}`, trainee_name: 'x', program_name: 'x', issue_date: '2026-12-24', enrollment: x._id, customer: c._id });
            assert.equal((await change(tl, x, { resetProgress: true })).data.code, 'HAS_CERTIFICATE');
            await Certificate.updateOne({ _id: cert._id }, { $set: { status: 'Cancelled' } });
            assert.equal((await change(tl, x, { program: wrong._id, resetProgress: true })).data.code, 'SAME_PROGRAM');
            const second = await e('POST', '/api/v2/enrollments', { customer: c._id, program: right._id });
            assert.equal(second.status, 201);
            assert.equal((await change(tl, x, { resetProgress: true })).data.code, 'ALREADY_ENROLLED');
            // a course without modules or an open group: one module of its own, and the waiting list
            const r = await change(tl, x, { program: empty._id, resetProgress: true, certificateDelivery: 'pdf' });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            assert.equal(r.data.item.modules.length, 1);
            assert.equal(r.data.item.cohort, null);
            assert.ok(r.data.item.waitingSince);
            assert.equal(r.data.item.certificateDelivery, 'pdf');
            await Enrollment.updateOne({ _id: x._id }, { $set: { status: 'withdrawn' } });
            const now = await Enrollment.findById(x._id).lean();
            assert.equal((await change(tl, now, { program: wrong._id, resetProgress: true })).data.code, 'NOT_OPEN');
        });
    } finally {
        await User.updateMany({ email: new RegExp(`cp-.*-${tag}@test.local`) }, { status: 'disabled' });
        server.close();
        await mongoose.disconnect();
    }
});
