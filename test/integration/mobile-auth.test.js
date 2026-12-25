// (8 Dec 2026) The phone app signs in with a bearer token instead of a cookie: one sign-in for
// customers and staff, the same lock and disabled-account rules, sign-out ends the session, and a
// password change hands the app a fresh token. Needs TEST_MONGO_URI.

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

test('phone app sign-in with a bearer token', { skip }, async () => {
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
    const Session = require('../../models/Session');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const cust = await User.create({ name: 'عميل التطبيق', email: `ma-cu-${tag}@test.local`, password: hash, role: 'customer' });
    const emp = await User.create({ name: 'موظف التطبيق', email: `ma-emp-${tag}@test.local`, password: hash, role: 'employee' });
    const off = await User.create({ name: 'Off', email: `ma-off-${tag}@test.local`, password: hash, role: 'customer', status: 'disabled' });

    const call = async (method, url, { body, token } = {}) => {
        const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
        let data = null;
        try { data = await res.json(); } catch { data = null; }
        return { status: res.status, data, cookies: res.headers.getSetCookie() };
    };

    try {
        const cfg = await call('GET', '/api/auth/app/config');
        assert.equal(cfg.status, 200);
        assert.ok(cfg.data.minVersion);

        assert.equal((await call('POST', '/api/auth/app/login', { body: { email: cust.email, password: 'nope' } })).data.code, 'BAD_CREDENTIALS');
        assert.equal((await call('POST', '/api/auth/app/login', { body: { email: off.email, password: pw } })).data.code, 'DISABLED');

        // customers and staff both sign in here; no cookie, a token instead
        const c = await call('POST', '/api/auth/app/login', { body: { email: cust.email.toUpperCase(), password: pw } });
        assert.equal(c.status, 200, JSON.stringify(c.data));
        assert.ok(c.data.token && c.data.token.length > 20);
        assert.equal(c.cookies.length, 0, 'no cookie for the app');
        assert.equal(c.data.user.isStaff, false);
        const e = await call('POST', '/api/auth/app/login', { body: { email: emp.email, password: pw } });
        assert.equal(e.data.user.isStaff, true);
        const sess = await Session.findOne({ user: emp._id, revokedAt: null }).sort({ createdAt: -1 }).lean();
        assert.ok(sess.userAgent.startsWith('Nibras app'), 'the device shows as the app');
        assert.ok(+sess.expiresAt - Date.now() > 20 * 864e5, 'the app stays signed in longer');

        // the token works on the API, with the same permissions as the portal
        const me = await call('GET', '/api/v2/me', { token: c.data.token });
        assert.equal(me.status, 200);
        assert.equal(me.data.user.email, cust.email);
        assert.equal((await call('GET', '/api/v2/my/enrollments', { token: c.data.token })).status, 200);
        assert.equal((await call('GET', '/api/v2/customers', { token: c.data.token })).status, 403, 'a customer token reaches no staff route');
        assert.equal((await call('GET', '/api/v2/customers', { token: e.data.token })).status, 200);
        assert.equal((await call('GET', '/api/v2/me', { token: 'not-a-real-token-at-all-xxxxx' })).status, 401);

        // (9 Dec 2026) a website page opened from the app already signed in: once, customers only, this site only
        const h = await call('POST', '/api/auth/app/handoff', { token: c.data.token, body: { to: '/pages/ar/certificate.html?id=x' } });
        assert.equal(h.status, 200);
        const openPath = new URL(h.data.url).pathname;
        const first = await fetch(base + openPath, { redirect: 'manual' });
        assert.equal(first.status, 302);
        assert.equal(first.headers.get('location'), '/pages/ar/certificate.html?id=x');
        assert.ok(first.headers.getSetCookie().some((x) => x.startsWith('nibras_token=')), 'a website session starts');
        const again = await fetch(base + openPath, { redirect: 'manual' });
        assert.equal(again.headers.get('location'), '/pages/ar/login.html', 'the link works once');
        assert.equal((await call('POST', '/api/auth/app/handoff', { token: e.data.token, body: { to: '/' } })).status, 403, 'not for staff');
        const evil = await call('POST', '/api/auth/app/handoff', { token: c.data.token, body: { to: '//evil.example' } });
        const ev = await fetch(base + new URL(evil.data.url).pathname, { redirect: 'manual' });
        assert.equal(ev.headers.get('location'), '/', 'never another site');

        // a password change gives the app a new token; the old one stops working
        const ch = await call('POST', '/api/v2/me/password', { token: c.data.token, body: { currentPassword: pw, newPassword: 'New-password-456' } });
        assert.equal(ch.status, 200, JSON.stringify(ch.data));
        assert.ok(ch.data.token);
        assert.equal((await call('GET', '/api/v2/me', { token: c.data.token })).status, 401);
        assert.equal((await call('GET', '/api/v2/me', { token: ch.data.token })).status, 200);

        // signing out ends the session
        await call('POST', '/api/auth/logout', { token: e.data.token });
        assert.equal((await call('GET', '/api/v2/me', { token: e.data.token })).status, 401);
    } finally {
        await Session.deleteMany({ user: { $in: [cust._id, emp._id, off._id] } });
        await User.deleteMany({ _id: { $in: [cust._id, emp._id, off._id] } });
        server.close();
        await mongoose.disconnect();
    }
});
