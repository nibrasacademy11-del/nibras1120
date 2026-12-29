// The owner and the general manager give any account the password they choose, and read again the one
// that was given; a password the person chose alone is never readable (29 Dec 2026).
//   TEST_MONGO_URI=mongodb://127.0.0.1:27018/<fresh name>?replicaSet=rs0 node --test test/integration/account-password.test.js

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const TEST_URI = process.env.TEST_MONGO_URI || '';
const liveUri = () => {
    try { return (fs.readFileSync(path.join(__dirname, '..', '..', '.env'), 'utf8').match(/^MONGO_URI=(.+)$/m) || [])[1]?.trim(); } catch { return ''; }
};
const skip = !TEST_URI ? 'TEST_MONGO_URI is not set' : TEST_URI === liveUri() ? 'TEST_MONGO_URI is the live database: refusing to run' : false;

test('passwords the management gives', { skip }, async (t) => {
    process.env.MONGO_URI = TEST_URI;
    process.env.JWT_SECRET = 'integration-' + Math.random();
    for (const k of ['EMAIL_USER', 'EMAIL_PASS', 'ADMIN_EMAIL', 'ADMIN_PASSWORD']) process.env[k] = '';
    process.env.MAIL_CAPTURE = '1';
    const mongoose = require('mongoose');
    const bcrypt = require('bcryptjs');
    const app = require('../../server.js');
    const User = require('../../models/User');
    const Customer = require('../../models/Customer');
    const AuditLog = require('../../models/AuditLog');
    const mail = require('../../lib/mail');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const mk = (role, name, extra = {}) => User.create({ name, email: `ap-${name.toLowerCase()}-${tag}@test.local`, password: hash, role, ...extra });
    const owner = await mk('super_admin', 'Owner');
    const primary = await mk('super_admin', 'Primary', { isPrimaryOwner: true });
    const gm = await mk('assistant', 'Gm');
    const leader = await mk('team_leader', 'Leader');
    const support = await mk('customer_service', 'Support');
    const employee = await mk('employee', 'Employee');
    const cu = await mk('customer', 'Client', { emailVerifiedAt: new Date() });
    const file = await Customer.create({ customerNo: `NB-8${String(Date.now()).slice(-8)}`, internalId: `ap-${tag}`, nameAr: 'عميلة', user: cu._id, owner: employee._id, status: 'customer', contact: { email: cu.email } });

    const client = () => {
        const jar = {};
        return async (method, url, body) => {
            const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') }, body: body ? JSON.stringify(body) : undefined });
            for (const c of res.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); if (v === '') delete jar[k]; else jar[k] = v; }
            return { status: res.status, data: await res.json().catch(() => null) };
        };
    };
    const login = async (email, password = pw) => { const c = client(); return { c, status: (await c('POST', '/api/auth/login', { email, password })).status }; };
    const set = (c, u, body) => c('POST', `/api/v2/users/${u._id}/password`, body);
    const show = (c, u) => c('POST', `/api/v2/users/${u._id}/password/show`);

    try {
        const boss = (await login(gm.email)).c;
        const top = (await login(owner.email)).c;

        await t.test('a password they chose themselves is never shown, to anyone', async () => {
            for (const c of [boss, top]) {
                const r = await show(c, cu);
                assert.equal(r.status, 200, JSON.stringify(r.data));
                assert.deepEqual(r.data, { kept: false });
            }
        });

        await t.test('the general manager gives a customer any password, and can read it again', async () => {
            const old = (await login(cu.email)).c;
            const r = await set(boss, cu, { password: '12345678' });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            assert.equal((await old('GET', '/api/auth/me')).status, 401, 'devices signed in with the old one are signed out');
            assert.notEqual((await login(cu.email)).status, 200, 'the old password stops');
            const fresh = await login(cu.email, '12345678');
            assert.equal(fresh.status, 200);
            assert.equal((await fresh.c('GET', '/api/auth/me')).data.user.mustChangePassword, false, 'they are not forced to change it');
            const seen = await show(top, cu);
            assert.equal(seen.data.password, '12345678');
            assert.equal(seen.data.by, 'Gm');
            assert.equal(seen.data.mustChange, false);
        });

        await t.test('the person is told by email, without the password in it', () => {
            const m = mail.outbox.filter((x) => x.kind === 'password-set').at(-1);
            assert.ok(m, 'an email was sent');
            assert.match(String(m.to), new RegExp(cu.email));
            assert.ok(!JSON.stringify(m).includes('12345678'), 'never the password itself');
        });

        await t.test('it is kept encrypted, never in clear, and written in the log and in the file', async () => {
            const u = await User.findById(cu._id).lean();
            assert.ok(u.tempPasswordEnc && !u.tempPasswordEnc.includes('12345678'));
            const actions = (await AuditLog.find({ resourceId: String(cu._id) }).lean()).map((a) => a.action);
            for (const a of ['users.password_set', 'users.password_shown', 'users.password_not_kept']) assert.ok(actions.includes(a), a);
            assert.ok(!JSON.stringify(await AuditLog.find({ resourceId: String(cu._id) }).lean()).includes('12345678'));
            const timeline = await boss('GET', `/api/v2/customers/${file._id}/timeline`);
            assert.ok(timeline.data.items.some((e) => e.summary === 'Website account password changed by Gm'));
        });

        await t.test('staff who open the file do not read it; the temporary one stays for them as before', async () => {
            const cs = (await login(support.email)).c;
            const card = await cs('GET', `/api/v2/customers/${file._id}/account`);
            assert.equal(card.data.account.tempPassword, '');
            assert.equal(card.data.account.tempPasswordEnc, undefined);
            assert.equal(card.data.canSetPassword, false);
            assert.equal((await boss('GET', `/api/v2/customers/${file._id}/account`)).data.canSetPassword, true);
            await set(boss, cu, { password: 'temp-12345', mustChange: true });
            assert.equal((await cs('GET', `/api/v2/customers/${file._id}/account`)).data.account.tempPassword, 'temp-12345');
        });

        await t.test('once the customer chooses their own, the kept copy is gone', async () => {
            const c = await login(cu.email, 'temp-12345');
            assert.equal((await c.c('GET', '/api/auth/me')).data.user.mustChangePassword, true);
            assert.equal((await c.c('POST', '/api/v2/me/password', { currentPassword: 'temp-12345', newPassword: 'my-own-secret-9' })).status, 200);
            assert.deepEqual((await show(boss, cu)).data, { kept: false });
            assert.equal((await User.findById(cu._id).lean()).tempPasswordEnc, '');
        });

        await t.test('employees’ passwords too', async () => {
            assert.equal((await set(boss, employee, { password: 'team-pass-1' })).status, 200);
            assert.equal((await login(employee.email, 'team-pass-1')).status, 200);
            assert.equal((await show(boss, employee)).data.password, 'team-pass-1');
        });

        await t.test('limits: length, your own, a chairman’s, the primary chairman’s, and other positions', async () => {
            assert.equal((await set(boss, cu, { password: '1234' })).data.code, 'WEAK_PASSWORD');
            assert.equal((await set(boss, cu, {})).data.code, 'PASSWORD_REQUIRED');
            assert.equal((await set(boss, gm, { password: 'whatever-1' })).data.code, 'SELF');
            assert.equal((await set(boss, owner, { password: 'whatever-1' })).data.code, 'OWNER_ONLY');
            assert.equal((await show(boss, owner)).data.code, 'OWNER_ONLY');
            assert.notEqual((await set(top, primary, { password: 'whatever-1' })).status, 200);
            for (const u of [leader, support]) {
                const c = (await login(u.email)).c;
                assert.equal((await set(c, cu, { password: 'whatever-1' })).status, 403, u.name);
                assert.equal((await show(c, cu)).status, 403, u.name);
            }
            const customer = (await login(cu.email, 'my-own-secret-9')).c;
            assert.equal((await show(customer, employee)).status, 403);
        });
    } finally {
        server.close();
        await mongoose.disconnect();
    }
});
