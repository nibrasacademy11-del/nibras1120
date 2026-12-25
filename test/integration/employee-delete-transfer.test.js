// Moving everything an employee holds to another, and deleting an employee for good (24 Dec 2026).
//   TEST_MONGO_URI=mongodb://127.0.0.1:27018/<fresh name>?replicaSet=rs0 node --test test/integration/employee-delete-transfer.test.js

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const TEST_URI = process.env.TEST_MONGO_URI || '';
const liveUri = () => {
    try { return (fs.readFileSync(path.join(__dirname, '..', '..', '.env'), 'utf8').match(/^MONGO_URI=(.+)$/m) || [])[1]?.trim(); } catch { return ''; }
};
const skip = !TEST_URI ? 'TEST_MONGO_URI is not set' : TEST_URI === liveUri() ? 'TEST_MONGO_URI is the live database: refusing to run' : false;

test('an employee’s data moves, and an employee is deleted for good', { skip }, async (t) => {
    process.env.MONGO_URI = TEST_URI;
    process.env.JWT_SECRET = 'integration-' + Math.random();
    for (const k of ['EMAIL_USER', 'EMAIL_PASS', 'ADMIN_EMAIL', 'ADMIN_PASSWORD']) process.env[k] = '';
    const mongoose = require('mongoose');
    const bcrypt = require('bcryptjs');
    const app = require('../../server.js');
    const m = (n) => require(`../../models/${n}`);
    const [User, Team, Employee, Customer, Enrollment, Task, Certificate, AuditLog, Notification] = ['User', 'Team', 'Employee', 'Customer', 'Enrollment', 'Task', 'Certificate', 'AuditLog', 'Notification'].map(m);
    const { CommissionLine, CommissionSplit } = m('commission');
    const { AttendanceRecord } = m('attendance');
    const F = m('finance');
    await require('../../config/db')();
    await m('RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const mk = (role, n = '') => User.create({ name: `${role}${n} ${tag}`, email: `ed-${role}${n}-${tag}@test.local`, password: hash, role });
    const [owner, gm, cs, lead, ann, ben, cat] = [await mk('super_admin'), await mk('assistant'), await mk('customer_service'), await mk('team_leader'), await mk('employee', '1'), await mk('employee', '2'), await mk('employee', '3')];
    const [t1, t2] = [await Team.create({ nameAr: `أ ${tag}`, leader: lead._id, leaderHistory: [{ leader: lead._id, from: new Date() }] }), await Team.create({ nameAr: `ب ${tag}` })];
    const file = {};
    for (const [i, [u, team]] of [[owner, null], [gm, null], [lead, t1], [ann, t1], [ben, t2], [cat, t2]].entries()) file[u._id] = await Employee.create({ user: u._id, employeeNo: `ED-${tag}-${i}`, nameAr: u.name, team: team && team._id });

    const login = async (u, password = pw) => {
        const jar = {};
        const call = async (method, url, body) => {
            const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') }, body: body ? JSON.stringify(body) : undefined });
            for (const c of res.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); if (v === '') delete jar[k]; else jar[k] = v; }
            return { status: res.status, data: await res.json().catch(() => null) };
        };
        call.first = await call('POST', '/api/auth/login', { email: u.email, password });
        return call;
    };

    try {
        const [o, g, s, l, a, b] = [await login(owner), await login(gm), await login(cs), await login(lead), await login(ann), await login(ben)];
        const customer = async (who, n) => {
            const r = await who('POST', '/api/v2/customers', { nameAr: n === 1 ? 'سارة محمود' : 'هاني فؤاد', contact: { phone: `010${n}${String(Math.random()).slice(2, 9)}` }, confirmNotDuplicate: true });
            assert.equal(r.status, 201, JSON.stringify(r.data));
            return r.data.item;
        };
        const [c1, c2] = [await customer(a, 1), await customer(a, 2)];
        const enrol = (c, status, i) => Enrollment.create({ enrollmentNo: `E-${tag}-${i}`, customer: c.id, program: new mongoose.Types.ObjectId(), programTitleAr: 'دبلوم', owner: ann._id, team: t1._id, ownerHistory: [{ owner: ann._id, team: t1._id, from: new Date() }], status });
        const [live, finished] = [await enrol(c1, 'active', 1), await enrol(c2, 'completed', 2)];
        const day = new Date(Date.now() + 864e5);
        await Task.create([{ title: 'اتصال', customer: c1.id, assignee: ann._id, team: t1._id, createdBy: ann._id, dueAt: day }, { title: 'قديمة', assignee: ann._id, createdBy: ann._id, status: 'done', dueAt: day }]);
        const acct = (await o('POST', '/api/v2/finance/accounts', { code: `ED-${tag}`, nameAr: 'خزينة', type: 'cash', currency: 'SAR', allowEmployees: true })).data.item;
        await o('POST', '/api/v2/commissions/rates', { user: ann._id, kind: 'employee', rate: 10, effectiveFrom: new Date(Date.now() - 864e5 * 30).toISOString(), reason: 'x' });
        const paid = (await o('POST', '/api/v2/payments', { customer: c1.id, account: acct._id, method: 'cash', amount: 1000, collectedBy: ann._id })).data.item;
        assert.equal(paid.status, 'confirmed');

        await t.test('only the owner and the general manager move or delete', async () => {
            for (const who of [s, l, a]) {
                assert.equal((await who('POST', `/api/v2/employees/${file[ann._id]._id}/transfer`, { transferTo: ben._id })).status, 403);
                assert.equal((await who('POST', `/api/v2/employees/${file[ann._id]._id}/delete`, { transferTo: ben._id, confirm: file[ann._id].employeeNo })).status, 403);
            }
            // even with every permission on employees given to them, deleting stays with the two roles
            await o('PUT', `/api/v2/users/${cs._id}/extra-grants`, { grants: { 'employees.manage': 'all' } });
            await User.updateOne({ _id: cs._id }, { $set: { extraGrants: [{ key: 'employees.manage', scope: 'all' }] } });
            assert.equal((await s('POST', `/api/v2/employees/${file[ann._id]._id}/delete`, { transferTo: ben._id, confirm: file[ann._id].employeeNo })).status, 403);
            assert.ok(await Employee.exists({ user: ann._id }));
        });

        await t.test('everything moves to the other employee, and both keep working', async () => {
            const id = file[ann._id]._id;
            assert.equal((await g('POST', `/api/v2/employees/${id}/transfer`, {})).data.code, 'BAD_RECEIVER');
            assert.equal((await g('POST', `/api/v2/employees/${id}/transfer`, { transferTo: ann._id })).data.code, 'BAD_RECEIVER');
            const r = await g('POST', `/api/v2/employees/${id}/transfer`, { transferTo: ben._id });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            assert.deepEqual([r.data.moved.customers, r.data.moved.enrollments, r.data.moved.tasks], [2, 2, 1]);
            for (const c of await Customer.find({ _id: { $in: [c1.id, c2.id] } }).lean()) {
                assert.deepEqual([String(c.owner), String(c.team)], [String(ben._id), String(t2._id)]);
                const h = c.ownerHistory;
                assert.equal(h.filter((x) => !x.to).length, 1, 'one open entry');
                assert.equal(String(h[h.length - 1].owner), String(ben._id));
                assert.equal(String(h[h.length - 2].owner), String(ann._id));
                assert.ok(h[h.length - 2].to, 'the old one is closed with its date');
            }
            for (const e of [live, finished]) assert.equal(String((await Enrollment.findById(e._id)).owner), String(ben._id));
            assert.equal(await Task.countDocuments({ assignee: ann._id, status: 'done' }), 1, 'finished tasks stay with who did them');
            assert.equal((await b('GET', `/api/v2/customers/${c1.id}`)).data.item.access, 'full');
            assert.notEqual((await a('GET', `/api/v2/customers/${c1.id}`)).data.item?.access, 'full');
            assert.equal((await a('GET', '/api/v2/me')).status, 200, 'still signed in');
            assert.equal(String((await F.Payment.findById(paid._id)).collectedBy), String(ann._id));
            assert.ok(await AuditLog.exists({ action: 'employee.data_transferred', resourceId: String(id) }));
        });

        await t.test('deleting asks for the number, and for who receives open work', async () => {
            const id = file[ben._id]._id;
            const no = file[ben._id].employeeNo;
            const seen = (await g('GET', `/api/v2/employees/${id}`)).data;
            assert.equal(seen.open.customers, 2);
            assert.equal((await g('GET', `/api/v2/employees/${file[ann._id]._id}`)).data.owed.commissions[0].amount, 100);
            assert.equal((await b('GET', `/api/v2/employees/${id}`)).data.owed, undefined, 'money only for management');
            assert.equal((await g('POST', `/api/v2/employees/${id}/delete`, { transferTo: cat._id })).data.code, 'CONFIRM_REQUIRED');
            assert.equal((await g('POST', `/api/v2/employees/${id}/delete`, { confirm: no })).data.code, 'TRANSFER_REQUIRED');
            assert.equal((await b('GET', '/api/v2/me')).status, 200, 'a refused deletion changes nothing');
        });

        await t.test('deleted for good: no account, no file, nothing personal; the accounts stay whole', async () => {
            await CommissionSplit.create({ enrollment: live._id, beneficiaries: [{ user: ann._id, share: 60 }, { user: cat._id, share: 40 }] });
            await AttendanceRecord.collection.insertOne({ user: ann._id, date: '2026-12-01' });
            await Customer.updateOne({ _id: c2.id }, { $set: { owner: ann._id } });
            const { _id: id, employeeNo } = file[ann._id];
            const r = await g('POST', `/api/v2/employees/${id}/delete`, { transferTo: cat._id, confirm: employeeNo.toLowerCase() });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            assert.equal(r.data.moved.customers, 1);
            assert.equal((await a('GET', '/api/v2/me')).status, 401, 'signed out');
            assert.equal((await login(ann)).first.status, 401);
            assert.equal(await Employee.exists({ user: ann._id }), null);
            const left = await User.findById(ann._id).lean();
            assert.deepEqual([left.name, left.email.endsWith('@deleted.invalid'), left.phone, left.status], [ann.name, true, '', 'disabled']);
            assert.equal(await AttendanceRecord.countDocuments({ user: ann._id }) + await Notification.countDocuments({ user: ann._id }), 0);
            // no list shows them
            assert.ok(!(await o('GET', '/api/v2/accounts?kind=staff')).data.items.some((u) => u._id === String(ann._id)));
            assert.ok(!(await o('GET', '/api/auth/users')).data.users.some((u) => u._id === String(ann._id)));
            for (const st of ['active', 'left']) assert.ok(!(await o('GET', `/api/v2/employees?status=${st}`)).data.items.some((e) => e.employeeNo === employeeNo));
            assert.equal((await o('POST', `/api/v2/users/${ann._id}/role`, { role: 'employee' })).status, 404, 'cannot be brought back');
            assert.equal((await o('DELETE', `/api/auth/users/${ann._id}`)).status, 404);
            // the receipt still names who collected, the commission is still there, the balance is the same
            assert.equal((await o('GET', `/api/v2/payments/${paid._id}`)).data.item.collectedBy.name, ann.name);
            assert.equal((await CommissionLine.findOne({ beneficiary: ann._id })).amount, 100);
            assert.equal((await o('GET', '/api/v2/finance/accounts')).data.items.find((x) => x._id === acct._id).balance, 1000);
            const split = await CommissionSplit.findOne({ enrollment: live._id }).lean();
            assert.deepEqual(split.beneficiaries.map((x) => [String(x.user), x.share]), [[String(cat._id), 100]]);
            assert.ok(await AuditLog.exists({ action: 'employee.deleted', resourceId: String(id) }));
            // the same email starts again as someone new
            const again = await o('POST', '/api/v2/employees', { nameAr: 'موظف جديد', email: ann.email });
            assert.equal(again.status, 201, JSON.stringify(again.data));
            assert.notEqual(String(again.data.item.user), String(ann._id));
        });

        await t.test('a team leader leaves the team without one; owners are protected; nobody deletes themselves', async () => {
            assert.equal((await g('POST', `/api/v2/employees/${file[owner._id]._id}/delete`, { confirm: file[owner._id].employeeNo })).data.code, 'OWNER_ONLY');
            assert.equal((await g('POST', `/api/v2/employees/${file[gm._id]._id}/delete`, { confirm: file[gm._id].employeeNo })).data.code, 'SELF');
            const r = await o('POST', `/api/v2/employees/${file[lead._id]._id}/delete`, { confirm: file[lead._id].employeeNo });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            const team = await Team.findById(t1._id).lean();
            assert.equal(team.leader, null);
            assert.ok(team.leaderHistory[0].to);
        });
    } finally {
        server.close();
        await mongoose.disconnect();
    }
});
