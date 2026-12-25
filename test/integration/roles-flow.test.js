// The four staff accounts (16 Nov 2026): the assistant sees everything but the money; anyone's
// role changes from the sign-in accounts page (with the employee file following); an employee's
// data request reaches the customer's employee, their team leader, the owner and the assistant.
// Needs TEST_MONGO_URI (a test database).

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

test('roles flow', { skip }, async (t) => {
    process.env.MONGO_URI = TEST_URI;
    process.env.JWT_SECRET = 'integration-' + Math.random();
    process.env.EMAIL_USER = '';
    process.env.EMAIL_PASS = '';
    process.env.ADMIN_EMAIL = '';
    process.env.ADMIN_PASSWORD = '';
    process.env.MAIL_CAPTURE = '1';
    const mongoose = require('mongoose');
    const bcrypt = require('bcryptjs');
    const app = require('../../server.js');
    const User = require('../../models/User');
    const Customer = require('../../models/Customer');
    const Employee = require('../../models/Employee');
    const Team = require('../../models/Team');
    const Notification = require('../../models/Notification');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const mk = (role, n) => User.create({ name: `${role} ${n}`, email: `rl-${n}-${tag}@test.local`, password: hash, role });
    const owner = await mk('super_admin', 'o');
    const assistant = await mk('customer_support', 'a'); // an old customer service account
    const leader = await mk('team_leader', 'l');
    const emp1 = await mk('employee', 'e1');
    const emp2 = await mk('employee', 'e2');
    const buyer = await mk('customer', 'c');
    const team = await Team.create({ nameAr: `فريق ${tag}`, leader: leader._id });
    const cust = await Customer.create({ customerNo: `NB-8${String(Date.now()).slice(-8)}`, internalId: `rl-${tag}`, nameAr: 'عميل الأدوار', owner: emp1._id, team: team._id, status: 'customer', contact: { email: `rl-cust-${tag}@test.local`, phone: '01099988877', phoneNorm: require('../../lib/customerData').normalizePhone('01099988877') } });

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

    try {
        const O = await login(owner);
        const A = await login(assistant);

        await t.test('the general manager: everything of the owner except the home page totals and charts (12 Dec 2026)', async () => {
            assert.equal((await A('GET', '/api/v2/insights')).status, 403, 'the totals and the charts are the owner\'s');
            assert.ok((await O('GET', '/api/v2/insights')).data.money, 'the owner sees them');
            const home = (await A('GET', '/api/v2/dashboard')).data;
            assert.equal(home.academy, undefined, 'no totals on the home page');
            assert.equal(typeof home.attention.payments, 'number', 'what waits for a decision');
            for (const url of ['/api/v2/finance/today', '/api/v2/finance/receivables', '/api/v2/finance/summary', '/api/v2/audit', '/api/v2/settings', '/api/v2/roles', '/api/v2/payroll/runs', '/api/v2/system/health', '/api/auth/users']) {
                assert.equal((await A('GET', url)).status, 200, url);
            }
            const ids = async (c) => (await c('GET', '/api/v2/reports')).data.items.map((r) => r.id);
            assert.deepEqual(await ids(A), await ids(O), 'the same reports');
            assert.equal((await A('GET', `/api/v2/customers/${cust._id}`)).data.item.access, 'full', 'every customer, in full');
            assert.equal((await A('PUT', '/api/v2/roles/assistant', { grants: {}, reason: 'x' })).data.code, 'SELF_APPROVAL', 'the owner decides for the manager role');
            assert.equal((await A('DELETE', `/api/auth/users/${owner._id}`)).status, 403, 'never an owner account');
            assert.equal((await A('PUT', `/api/auth/users/${owner._id}`, { name: 'x' })).status, 403);
        });

        await t.test('the general manager adds to teams and moves between them at once; the customers follow', async () => {
            const team2 = await Team.create({ nameAr: `فريق تاني ${tag}` });
            const emp = await Employee.create({ user: emp1._id, employeeNo: `EMP-T${tag}`, nameAr: `منقول ${tag}`, status: 'active' });
            const found = (await A('GET', `/api/v2/team-join-requests/available?q=${encodeURIComponent(`منقول ${tag}`)}`)).data;
            assert.equal(found.direct, true);
            assert.ok(found.items.some((i) => String(i.employee) === String(emp._id)));
            const add = await A('POST', '/api/v2/team-join-requests', { employee: emp._id, team: team._id });
            assert.equal(add.status, 201, JSON.stringify(add.data));
            assert.equal(String((await Employee.findById(emp._id)).team), String(team._id), 'in the team with no request to accept');
            // already in a team: found with their team, and moved to another one
            const again = (await A('GET', `/api/v2/team-join-requests/available?q=${encodeURIComponent(`منقول ${tag}`)}`)).data;
            assert.equal(String(again.items.find((i) => String(i.employee) === String(emp._id)).team._id), String(team._id));
            assert.equal((await A('POST', '/api/v2/team-join-requests', { employee: emp._id, team: team._id })).data.code, 'SAME_TEAM');
            assert.equal((await A('POST', '/api/v2/team-join-requests', { employee: emp._id, team: team2._id })).status, 201);
            assert.equal(String((await Customer.findById(cust._id)).team), String(team2._id), 'the customers go along');
            const now = await Employee.findById(emp._id);
            assert.equal(now.history.filter((h) => !h.to).length, 1);
            // and back, then out, from the team's members
            const back = await A('PUT', `/api/v2/employees/${emp._id}`, { team: team._id, __v: now.__v });
            assert.equal(back.status, 200, JSON.stringify(back.data));
            // a team leader still sends requests, only to people in no team
            const L = await login(leader);
            assert.equal((await L('POST', '/api/v2/team-join-requests', { employee: emp._id })).data.code, 'IN_A_TEAM');
            await Employee.deleteOne({ _id: emp._id });
            await Customer.updateOne({ _id: cust._id }, { $set: { team: team._id } });
        });

        await t.test('anyone\'s role from the sign-in accounts page; the employee file follows', async () => {
            const list = await A('GET', `/api/v2/accounts?q=${tag}`);
            assert.equal(list.status, 200);
            assert.equal(list.data.items.find((u) => u.email === assistant.email).role, 'assistant', 'customer service reads as the assistant');
            // a customer becomes an employee
            const r = await A('POST', `/api/v2/users/${buyer._id}/role`, { role: 'employee' });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            assert.equal((await User.findById(buyer._id)).role, 'employee');
            assert.equal((await Employee.findOne({ user: buyer._id })).status, 'active', 'an employee file was made');
            // and back to a customer: the file is closed and kept
            assert.equal((await A('POST', `/api/v2/users/${buyer._id}/role`, { role: 'customer' })).status, 200);
            assert.equal((await Employee.findOne({ user: buyer._id })).status, 'left');
            // an employee with customers hands them over first
            assert.equal((await A('POST', `/api/v2/users/${emp1._id}/role`, { role: 'customer' })).data.code, 'HAS_CUSTOMERS');
            // only the owner makes an owner; nobody changes their own role
            assert.equal((await A('POST', `/api/v2/users/${emp2._id}/role`, { role: 'super_admin' })).status, 403);
            assert.equal((await A('POST', `/api/v2/users/${assistant._id}/role`, { role: 'employee' })).data.code, 'SELF');
            const E2 = await login(emp2);
            assert.equal((await E2('GET', '/api/v2/accounts')).status, 403, 'not for employees');
            assert.equal((await E2('POST', `/api/v2/users/${buyer._id}/role`, { role: 'employee' })).status, 403);
        });

        await t.test('any owner changes another owner, even the old primary owner; the assistant cannot (18 Nov 2026)', async () => {
            const owner2 = await User.create({ name: 'owner 2', email: `rl-o2-${tag}@test.local`, password: hash, role: 'super_admin', isPrimaryOwner: true });
            const staff = await O('GET', `/api/v2/accounts?kind=staff&q=${tag}`);
            assert.ok(staff.data.items.some((u) => u.email === owner2.email && u.role === 'super_admin'), 'the team tab lists the owners');
            assert.ok(!staff.data.items.some((u) => u.email === buyer.email && u.role === 'customer'), 'and no customers');
            assert.equal((await A('POST', `/api/v2/users/${owner2._id}/role`, { role: 'assistant' })).data.code, 'OWNER_ONLY');
            const down = await O('POST', `/api/v2/users/${owner2._id}/role`, { role: 'assistant' });
            assert.equal(down.status, 200, JSON.stringify(down.data));
            const now = await User.findById(owner2._id);
            assert.equal(now.role, 'assistant');
            assert.equal(now.isPrimaryOwner, false, 'no longer protected');
            assert.equal((await O('POST', `/api/v2/users/${owner2._id}/role`, { role: 'super_admin' })).status, 200, 'and back to an owner');
            assert.equal((await User.findById(owner2._id)).role, 'super_admin');
            await Employee.deleteMany({ user: owner2._id });
        });

        await t.test('customer numbers by hand: typed, refused when taken, changed after confirming (21 Nov 2026)', async () => {
            const typed = `MT-${tag.slice(-5).toUpperCase()}`;
            const made = await O('POST', '/api/v2/customers', { nameAr: 'عميل برقم يدوي', contact: { phone: `0102${String(Date.now()).slice(-7)}` }, customerNo: typed.toLowerCase() });
            assert.equal(made.status, 201, JSON.stringify(made.data));
            assert.equal(made.data.item.customerNo, typed);
            const free = await O('GET', `/api/v2/customers/number-free?no=${typed}`);
            assert.equal(free.data.free, false);
            assert.equal((await O('POST', '/api/v2/customers', { nameAr: 'عميل تاني', contact: { phone: `0103${String(Date.now()).slice(-7)}` }, customerNo: typed })).data.code, 'NUMBER_TAKEN');
            const E1 = await login(emp1);
            assert.equal((await E1('POST', '/api/v2/customers', { nameAr: 'عميل موظف', contact: { phone: `0104${String(Date.now()).slice(-7)}` }, customerNo: `${typed}9` })).status, 403, 'an employee does not type numbers');
            // changing it needs the confirmation; the old number still finds the file
            const id = made.data.item.id;
            assert.equal((await O('POST', `/api/v2/customers/${id}/number`, { customerNo: `${typed}-2` })).data.code, 'CONFIRM_REQUIRED');
            const ch = await A('POST', `/api/v2/customers/${id}/number`, { customerNo: `${typed}-2`, confirm: true, reason: 'test' });
            assert.equal(ch.status, 200, JSON.stringify(ch.data));
            assert.deepEqual(ch.data.previousNumbers, [typed]);
            const found = await O('GET', `/api/v2/customers/search?q=${encodeURIComponent(typed)}`);
            assert.ok(found.data.items.some((c) => c.id === id && c.match === 'exact'), 'the old number finds it');
            await Customer.collection.deleteOne({ _id: new mongoose.Types.ObjectId(id) });
        });

        await t.test('the flexible search: a close number or a name spelled another way; what each role sees (21 Nov 2026)', async () => {
            // the customer of the team: عميل الأدوار, mobile 01099988877, with emp1 in the leader's team
            const byName = await O('GET', `/api/v2/customers/search?q=${encodeURIComponent('عميل الادوار')}`);
            const hit = byName.data.items.find((c) => c.id === String(cust._id));
            assert.ok(hit, 'found with ا for أ');
            assert.equal(hit.contact.phone, '01099988877', 'the owner sees the data');
            const close = await O('GET', '/api/v2/customers/search?q=01099988878');
            assert.ok(close.data.items.some((c) => c.id === String(cust._id) && c.match === 'close'), 'one digit off: close');
            const L = await login(leader);
            const asLeader = await L('GET', '/api/v2/customers/search?q=0109998887');
            assert.equal(asLeader.status, 200);
            assert.ok(asLeader.data.items.some((c) => c.id === String(cust._id)), 'a team leader finds it too');
            const E2 = await login(emp2);
            assert.equal((await E2('GET', '/api/v2/customers/search?q=01099988877')).status, 403, 'not for employees (they keep the exact lookup)');
        });

        await t.test('an employee finds a customer by mobile: the name and who they are with; the request reaches four people', async () => {
            const E2 = await login(emp2);
            const look = await E2('GET', '/api/v2/customers/lookup?q=01099988877');
            assert.equal(look.status, 200);
            assert.equal(look.data.items.length, 1);
            assert.equal(look.data.items[0].owner.id, String(emp1._id));
            assert.equal(look.data.items[0].status, undefined);
            const req = await E2('POST', `/api/v2/customers/${cust._id}/access-requests`, { sections: ['contact'], purpose: 'متابعة سداد القسط', durationHours: 2 });
            assert.equal(req.status, 201, JSON.stringify(req.data));
            for (const u of [emp1, leader, owner, assistant]) {
                assert.ok(await Notification.exists({ user: u._id, type: 'access_request' }), u.email);
            }
            // the team leader decides for the team's files
            const L = await login(leader);
            const inbox = (await L('GET', '/api/v2/access-requests?box=incoming')).data.items;
            const r = inbox.find((x) => x._id === req.data.item._id);
            assert.ok(r, 'the leader sees it');
            const ok = await L('POST', `/api/v2/access-requests/${r._id}/decide`, { decision: 'approve', __v: r.__v });
            assert.equal(ok.status, 200, JSON.stringify(ok.data));
            assert.equal((await E2('GET', `/api/v2/customers/${cust._id}`)).data.item.access, 'granted');
        });
    } finally {
        await Customer.deleteOne({ _id: cust._id });
        await Team.deleteOne({ _id: team._id });
        await Employee.deleteMany({ user: buyer._id });
        await User.updateMany({ email: new RegExp(`rl-.*-${tag}@test.local`) }, { status: 'disabled' });
        server.close();
        await mongoose.disconnect();
    }
});
