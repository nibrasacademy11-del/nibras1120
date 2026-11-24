// A staff member who signs in on the website goes straight into the staff portal, signed in, and
// the website's header then shows the way back to the dashboard (25 Nov 2026).
// Runs only with TEST_MONGO_URI pointing at a TEST database (never the live one).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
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

test('staff signing in on the website', { skip }, async (t) => {
    Object.assign(process.env, {
        MONGO_URI: TEST_URI, JWT_SECRET: 'integration-' + Math.random(), EMAIL_USER: '', EMAIL_PASS: '', ADMIN_EMAIL: '', ADMIN_PASSWORD: '',
        STAFF_HOST: 'staff.test.local', CMS_HOST: '', SITE_URL: 'http://www.test.local', STAFF_COOKIE_DOMAIN: '.test.local'
    });
    delete process.env.MONGO_URI_FALLBACK;
    const mongoose = require('mongoose');
    const bcrypt = require('bcryptjs');
    const app = require('../../server.js');
    const User = require('../../models/User');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const port = server.address().port;
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const emails = { emp: `sfs-emp-${tag}@test.local`, cust: `sfs-cust-${tag}@test.local` };
    await User.create([
        { name: 'Staff Person', email: emails.emp, password: hash, role: 'employee' },
        { name: 'Customer Person', email: emails.cust, password: hash, role: 'student' }
    ]);

    const call = (host, method, url, body, cookie = '') => new Promise((resolve, reject) => {
        const data = body ? JSON.stringify(body) : null;
        const r = http.request({ host: '127.0.0.1', port, method, path: url, headers: { Host: host, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}) } }, (res) => {
            let b = '';
            res.on('data', (c) => { b += c; });
            res.on('end', () => { let j; try { j = JSON.parse(b); } catch { j = b; } resolve({ status: res.statusCode, data: j, cookies: res.headers['set-cookie'] || [] }); });
        });
        r.on('error', reject);
        if (data) r.write(data);
        r.end();
    });
    const pair = (cookies, name) => (cookies.find((c) => c.startsWith(`${name}=`)) || '').split(';')[0];

    try {
        let staffCookie = '';
        await t.test('a staff account signed in on www gets the staff session and is sent to the portal', async () => {
            const r = await call('www.test.local', 'POST', '/api/auth/login', { email: emails.emp, password: pw });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            assert.equal(r.data.redirect, 'http://staff.test.local/portal/');
            const set = r.cookies.find((c) => c.startsWith('nibras_staff='));
            assert.ok(set, 'the staff cookie is set');
            assert.match(set, /Domain=\.?test\.local/i, 'shared with staff.*');
            assert.ok(!r.cookies.some((c) => c.startsWith('nibras_token=')), 'no customer cookie');
            staffCookie = pair(r.cookies, 'nibras_staff');
        });

        await t.test('the staff portal accepts that session', async () => {
            const me = await call('staff.test.local', 'GET', '/api/auth/me', null, staffCookie);
            assert.equal(me.status, 200);
            assert.equal(me.data.user.email, emails.emp);
        });

        await t.test('the website header learns to show the dashboard, and nothing more', async () => {
            const s = await call('www.test.local', 'GET', '/api/auth/staff-session', null, staffCookie);
            assert.deepEqual(s.data, { signedIn: true, name: 'Staff Person', url: 'http://staff.test.local/portal/' });
            const none = await call('www.test.local', 'GET', '/api/auth/staff-session');
            assert.deepEqual(none.data, { signedIn: false });
            const fake = await call('www.test.local', 'GET', '/api/auth/staff-session', null, 'nibras_staff=not-a-token');
            assert.deepEqual(fake.data, { signedIn: false });
        });

        await t.test('signing out ends it on both', async () => {
            await call('staff.test.local', 'POST', '/api/auth/logout', {}, staffCookie);
            const s = await call('www.test.local', 'GET', '/api/auth/staff-session', null, staffCookie);
            assert.equal(s.data.signedIn, false);
        });

        await t.test('customers still sign in on the website as before; a wrong password is still refused', async () => {
            const c = await call('www.test.local', 'POST', '/api/auth/login', { email: emails.cust, password: pw });
            assert.equal(c.status, 200);
            assert.equal(c.data.redirect, undefined);
            assert.ok(c.cookies.some((x) => x.startsWith('nibras_token=')));
            const bad = await call('www.test.local', 'POST', '/api/auth/login', { email: emails.emp, password: 'wrong-password-1' });
            assert.equal(bad.status, 401);
            const onStaff = await call('staff.test.local', 'POST', '/api/auth/login', { email: emails.cust, password: pw });
            assert.equal(onStaff.data.code, 'WRONG_PORTAL', 'customers still do not sign in on staff');
        });
    } finally {
        const ids = (await User.find({ email: { $in: Object.values(emails) } }).select('_id').lean()).map((u) => u._id);
        await require('../../models/Session').deleteMany({ user: { $in: ids } });
        await User.deleteMany({ _id: { $in: ids } });
        server.close();
        await mongoose.disconnect();
    }
});
