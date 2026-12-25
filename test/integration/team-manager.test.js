// (24 Dec 2026) The teams manager: one person over several teams, each with its own leader. Runs only with TEST_MONGO_URI pointing at a TEST database.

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

test('one manager over several teams', { skip }, async (t) => {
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
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const mk = (role, n = '') => User.create({ name: `${role}${n} ${tag}`, email: `tm-${role}${n}-${tag}@test.local`, password: hash, role });
    const people = {};
    for (const [k, role] of [['gm', 'assistant'], ['boss', 'employee'], ['boss2', 'team_manager'], ['l1', 'team_leader'], ['l2', 'team_leader'], ['l3', 'team_leader'], ['e1', 'employee'], ['e2', 'employee'], ['e3', 'employee']]) people[k] = await mk(role, k);
    const [t1, t2, t3] = [await Team.create({ nameAr: `أول ${tag}`, leader: people.l1._id }), await Team.create({ nameAr: `تاني ${tag}`, leader: people.l2._id }), await Team.create({ nameAr: `تالت ${tag}`, leader: people.l3._id })];
    const teamOf = { boss: t1, l1: t1, e1: t1, l2: t2, e2: t2, l3: t3, e3: t3 };
    for (const [i, [k, u]] of Object.entries(people).entries()) await Employee.create({ user: u._id, employeeNo: `TM-${tag}-${i}`, nameAr: u.name, team: teamOf[k]?._id || null });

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

    const Customer = require('../../models/Customer');
    const Notification = require('../../models/Notification');

    try {
        let n = 0;
        const customer = async (k) => {
            n += 1;
            return Customer.create({ customerNo: `TM-${tag}-${n}`, internalId: `tm-${tag}-${n}`, nameAr: `عميل ${k}`, status: 'lead', owner: people[k]._id, team: teamOf[k]._id, contact: { phone: `010${String(Date.now()).slice(-7)}${n}` } });
        };
        const c = { e1: await customer('e1'), e2: await customer('e2'), e3: await customer('e3'), l2: await customer('l2') };
        const id = (k) => people[k]._id;
        const g = await login(people.gm);
        const setTeams = (as, k, teams) => as('PUT', `/api/v2/team-managers/${id(k)}`, { teams: teams.map((x) => x._id) });

        await t.test('the general manager gives the role and the teams; nobody else can', async () => {
            assert.equal((await setTeams(g, 'boss', [t1, t2])).data.code, 'NOT_A_MANAGER', 'the role comes first');
            assert.equal((await g('POST', `/api/v2/users/${id('boss')}/role`, { role: 'team_manager' })).status, 200);
            assert.equal((await setTeams(await login(people.l1), 'boss', [t1, t2])).status, 403);
            const r = await setTeams(g, 'boss', [t1, t2]);
            assert.equal(r.status, 200, JSON.stringify(r.data));
            assert.equal((await setTeams(await login(people.boss), 'boss', [t1, t2, t3])).status, 403, 'not for themself either');
            assert.equal((await g('PUT', `/api/v2/team-managers/${id('boss')}`, { teams: ['nope'] })).status, 400);
            const teams = (await g('GET', '/api/v2/teams')).data.items;
            const one = teams.find((x) => x._id === String(t1._id));
            assert.deepEqual([one.leader._id, one.manager._id, one.leaderOutside], [String(id('l1')), String(id('boss')), false], 'the leader stays');
            assert.equal(await Notification.countDocuments({ user: id('boss'), type: 'team.manager' }), 1);
            assert.equal(await AuditLog.countDocuments({ action: 'team.manager_set', resourceId: String(id('boss')) }), 1);
        });

        const boss = await login(people.boss);
        const l1 = await login(people.l1);
        await t.test('the manager works on both teams, and only on them', async () => {
            const seen = (await boss('GET', '/api/v2/customers?limit=100')).data.items.map((x) => x.customerNo).sort();
            assert.deepEqual(seen, [c.e1, c.e2, c.l2].map((x) => x.customerNo).sort());
            assert.equal((await boss('PUT', `/api/v2/customers/${c.e2._id}`, { nameAr: 'عميل معدّل', __v: c.e2.__v })).status, 200);
            const mine = (await boss('GET', '/api/v2/my-team')).data;
            assert.equal(mine.teams.length, 2);
            assert.deepEqual(mine.members.map((x) => x.user).sort(), ['boss', 'l1', 'e1', 'l2', 'e2'].map((k) => String(id(k))).sort());
            assert.equal((await boss('GET', '/api/v2/team-invitations/teams')).data.items.length, 2);
        });

        await t.test('moves a customer between their teams, never outside them', async () => {
            const move = (as, who, to) => as('POST', `/api/v2/customers/${c[who]._id}/transfer`, { to: id(to), reason: 'تجربة' });
            assert.equal((await move(l1, 'e1', 'e2')).status, 403, 'a leader stays inside one team');
            assert.equal((await move(boss, 'e1', 'e2')).status, 200);
            assert.equal(String((await Customer.findById(c.e1._id)).team), String(t2._id));
            assert.equal((await move(boss, 'e1', 'e3')).status, 403);
            assert.ok([403, 404].includes((await move(boss, 'e3', 'e1')).status));
        });

        await t.test('no academy money, pay, roles or settings', async () => {
            for (const url of ['/api/v2/payroll/salaries', '/api/v2/payroll/runs', '/api/v2/roles', '/api/v2/targets', '/api/v2/audit']) assert.equal((await boss('GET', url)).status, 403, url);
            const l = (await boss('GET', '/api/v2/commissions')).data;
            assert.ok(!(l?.items || []).some((x) => String(x.beneficiary?._id || x.beneficiary) !== String(id('boss'))));
        });

        await t.test('the manager reviews the leaders; a leader does not review the manager', async () => {
            const month = new Date().toISOString().slice(0, 7);
            const board = async (as) => (await as('GET', `/api/v2/performance/board?month=${month}`)).data.items.map((x) => x.user);
            const his = await board(boss);
            assert.ok(his.includes(String(id('l1'))) && his.includes(String(id('l2'))) && !his.includes(String(id('e3'))));
            assert.ok(!(await board(l1)).includes(String(id('boss'))));
            assert.equal((await l1('POST', '/api/v2/performance', { month, user: id('boss') })).status, 403);
        });

        await t.test('a team has one manager; the role ending or leaving lets the teams go', async () => {
            await setTeams(g, 'boss2', [t2]);
            const manager = async (x) => String((await Team.findById(x._id)).manager || '');
            assert.deepEqual([await manager(t1), await manager(t2)], [String(id('boss')), String(id('boss2'))]);
            assert.equal((await boss('GET', '/api/v2/customers?limit=100')).data.items.some((x) => x.customerNo === c.e2.customerNo), false, 'at once');
            assert.equal((await g('POST', `/api/v2/users/${id('boss')}/role`, { role: 'employee' })).status, 200);
            assert.equal(await manager(t1), '');
            const file = await Employee.findOne({ user: id('boss2') });
            const left = await g('POST', `/api/v2/employees/${file._id}/offboard`, { reason: 'تجربة' });
            assert.equal(left.status, 200, JSON.stringify(left.data));
            assert.equal(await manager(t2), '');
            assert.deepEqual([String((await Team.findById(t1._id)).leader), String((await Team.findById(t2._id)).leader)], [String(id('l1')), String(id('l2'))]);
        });
    } finally {
        await User.updateMany({ email: new RegExp(`tm-.*-${tag}@test.local`) }, { status: 'disabled' });
        server.close();
        await mongoose.disconnect();
    }
});
