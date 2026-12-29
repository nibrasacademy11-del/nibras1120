// (29 Dec 2026) Everyone hears about what is theirs: the employee, the leader, the teams manager and the
// management; "send an alert" by the owner and the general manager; and the app's file on the website.
// Needs TEST_MONGO_URI (a test database, never the live one).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const TEST_URI = process.env.TEST_MONGO_URI;
function liveUri() {
    try { const m = fs.readFileSync(path.join(__dirname, '..', '..', '.env'), 'utf8').match(/^MONGO_URI=(.*)$/m); return m ? m[1].trim() : ''; } catch { return ''; }
}
const skip = !TEST_URI ? 'TEST_MONGO_URI is not set' : TEST_URI === liveUri() ? 'TEST_MONGO_URI is the live database: refusing to run' : false;

test('alerts for everyone, and alerts the management sends', { skip }, async (t) => {
    process.env.MONGO_URI = TEST_URI;
    process.env.JWT_SECRET = 'integration-' + Math.random();
    process.env.EMAIL_USER = ''; process.env.EMAIL_PASS = ''; process.env.ADMIN_EMAIL = ''; process.env.ADMIN_PASSWORD = '';
    process.env.MAIL_CAPTURE = '1';
    const apk = path.join(os.tmpdir(), `nibras-test-${process.pid}.apk`);
    fs.writeFileSync(apk, Buffer.alloc(3 * 1048576, 7));
    process.env.APP_APK_FILE = apk; process.env.APP_LATEST_VERSION = '9.8.7'; process.env.PLAY_STORE_URL = ''; process.env.APP_STORE_URL = '';
    const mongoose = require('mongoose');
    const bcrypt = require('bcryptjs');
    const app = require('../../server.js');
    const M = (n) => require(`../../models/${n}`);
    const [User, Customer, Course, Team, Employee, Enrollment, Notification, DeviceToken, Broadcast] = ['User', 'Customer', 'Course', 'Team', 'Employee', 'Enrollment', 'Notification', 'DeviceToken', 'Broadcast'].map(M);
    await require('../../config/db')();
    await Promise.all([Notification, DeviceToken].map((m) => m.init()));
    await M('RateHit').deleteMany({});
    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    t.after(async () => { server.close(); fs.rmSync(apk, { force: true }); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const person = (role, k) => User.create({ name: `Alert ${k} Person`, email: `al-${k}-${tag}@test.local`, password: hash, role });
    const [owner, gm, manager, leader, emp, other, s1, s2] = await Promise.all([['super_admin', 'owner'], ['assistant', 'gm'], ['team_manager', 'manager'], ['team_leader', 'leader'], ['employee', 'emp'], ['employee', 'other'], ['student', 's1'], ['student', 's2']].map((x) => person(...x)));
    const team = await Team.create({ nameAr: `فريق ${tag}`, leader: leader._id, manager: manager._id, active: true });
    for (const [i, u] of [leader, emp].entries()) await Employee.create({ user: u._id, employeeNo: `E-${tag}-${i}`, nameAr: u.name, team: team._id, status: 'active' });
    const signIn = async (user) => {
        const { token } = await (await fetch(`${base}/api/auth/app/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: user.email, password: pw }) })).json();
        return async (method, url, body) => {
            const x = await fetch(base + url, { method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
            return { s: x.status, j: await x.json().catch(() => null) };
        };
    };
    const [O, G, L, E, S] = await Promise.all([owner, gm, leader, emp, s1].map(signIn));
    const told = async (filter) => (await Notification.find(filter).lean()).map((n) => String(n.user)).sort();
    const are = (...l) => l.map((u) => String(u._id)).sort();
    const settle = async (id) => { for (let i = 0; i < 100; i++) { const b = await Broadcast.findById(id).lean(); if (b.status === 'sent') return b; await new Promise((r) => setTimeout(r, 50)); } throw new Error('never sent'); };

    let c;
    await t.test('a new customer: the leader, the manager and the management, not who added them, not other teams', async () => {
        const r = await E('POST', '/api/v2/customers', { nameAr: 'سالم محمد القحطاني', contact: { phone: '+966555000111' } });
        assert.equal(r.s, 201, JSON.stringify(r.j));
        c = await Customer.findOne({ nameAr: 'سالم محمد القحطاني' });
        assert.deepEqual(await told({ type: 'new_customer' }), are(owner, gm, manager, leader));
    });

    await t.test('a charge and a payment reach everyone above, and the customer hears of the payment', async () => {
        await Customer.updateOne({ _id: c._id }, { $set: { user: s1._id } });
        const { tell } = require('../../modules/crm/service');
        const ok = (r) => { assert.ok(r.s < 300, JSON.stringify(r)); return r.j; };
        const account = ok(await O('POST', '/api/v2/finance/accounts', { code: `AL-${tag}`, nameAr: `خزنة ${tag}`, nameEn: 'Cash', type: 'cash', currency: 'SAR' })).item;
        const charge = ok(await E('POST', '/api/v2/charges', { customer: String(c._id), description: 'رسوم', currency: 'SAR', listAmount: 3000 })).item;
        assert.deepEqual(await told({ type: 'charge_added' }), are(owner, gm, manager, leader));
        const pay = ok(await O('POST', '/api/v2/payments', { customer: String(c._id), charge: charge._id, account: account._id, method: 'cash', amount: 1000 })).item;
        assert.deepEqual(await told({ type: 'payment_recorded' }), are(gm, manager, leader, emp), 'everyone but the one who recorded it');
        assert.deepEqual(await told({ type: 'payment_received' }), are(s1));
        assert.ok(pay.receiptNo);
        const x = ok(await E('POST', '/api/v2/complaints', { customer: String(c._id), subject: 'تأخير', description: 'نص', category: 'service', priority: 'normal', channel: 'phone' })).item;
        assert.deepEqual(await told({ type: 'complaint' }), are(owner, gm, manager, leader));
        const fresh = (await O('GET', '/api/v2/complaints')).j.items.find((i) => (i._id || i.id) === (x._id || x.id));
        ok(await O('PUT', `/api/v2/complaints/${x._id || x.id}`, { status: 'in_progress', __v: fresh.__v }));
        assert.deepEqual(await told({ type: 'complaint_update' }), are(s1));
        assert.equal(await tell(null, null, null), 0, 'a broken alert never breaks the work');
    });

    await t.test('who may send an alert', async () => {
        for (const X of [L, E, S]) {
            assert.equal((await X('POST', '/api/v2/broadcasts', { kind: 'news', title: 'تجربة', audience: 'customers' })).s, 403);
            assert.equal((await X('GET', '/api/v2/broadcasts')).s, 403);
        }
        assert.equal((await O('POST', '/api/v2/broadcasts', { kind: 'news', title: '', audience: 'customers' })).s, 400);
        assert.equal((await O('POST', '/api/v2/broadcasts', { kind: 'news', title: 'تجربة', audience: 'everyone' })).s, 400);
        assert.equal((await O('POST', '/api/v2/broadcasts', { kind: 'news', title: 'تجربة', audience: 'program', target: String(new mongoose.Types.ObjectId()) })).s, 400);
        assert.equal(await Broadcast.countDocuments(), 0);
    });

    await t.test('an offer reaches every customer’s list, and only the phones with the website’s copy', async () => {
        assert.equal((await S('POST', '/api/v2/me/devices', { token: `store-${tag}-0123456789`, platform: 'android' })).s, 200);
        await DeviceToken.create({ token: `site-${tag}-0123456789`, user: s2._id, platform: 'android', channel: 'site', seenAt: new Date() });
        assert.deepEqual((await O('GET', '/api/v2/broadcasts/reach?audience=customers&kind=offer')).j, { people: 2, onPhone: 1 });
        assert.deepEqual((await O('GET', '/api/v2/broadcasts/reach?audience=customers&kind=news')).j, { people: 2, onPhone: 2 });
        assert.equal((await S('POST', '/api/v2/me/devices', { token: `store-${tag}-0123456789`, platform: 'android', off: ['news'] })).s, 200);
        assert.equal((await O('GET', '/api/v2/broadcasts/reach?audience=customers&kind=news')).j.onPhone, 1, 'whoever turned news off is not disturbed');
        const body = { kind: 'offer', title: 'خصم 20% لنهاية الشهر', body: 'على كل الدبلومات', audience: 'customers' };
        const r = await G('POST', '/api/v2/broadcasts', body);
        assert.equal(r.s, 201, JSON.stringify(r.j));
        await settle(r.j.item._id);
        assert.deepEqual(await told({ type: 'offer' }), are(s1, s2));
        assert.equal((await S('GET', '/api/v2/me/notifications')).j.items.filter((x) => x.type === 'offer').length, 1);
        assert.equal((await G('POST', '/api/v2/broadcasts', body)).s, 409, 'pressed twice');
        assert.equal((await O('GET', '/api/v2/broadcasts')).j.items[0].byName, gm.name);
    });

    await t.test('one program, those not enrolled, the staff, and one team', async () => {
        const program = await Course.create({ titleAr: `برنامج ${tag}`, titleEn: 'P', slug: `al-${tag}`, type: 'course', specialty: 'test', price: 100, status: 'available' });
        await Enrollment.collection.insertOne({ customer: c._id, program: program._id, status: Enrollment.OPEN_STATUSES[0], enrollmentNo: `N-${tag}` });
        const send = async (x) => { const r = await O('POST', '/api/v2/broadcasts', { kind: 'offer', title: `إلى ${x.audience}`, ...x }); assert.equal(r.s, 201, JSON.stringify(r.j)); await settle(r.j.item._id); return told({ titleAr: `إلى ${x.audience}` }); };
        assert.deepEqual(await send({ audience: 'program', target: String(program._id) }), are(s1));
        assert.deepEqual(await send({ audience: 'studying' }), are(s1));
        assert.deepEqual(await send({ audience: 'not_studying' }), are(s2));
        assert.deepEqual(await send({ audience: 'staff' }), are(owner, gm, manager, leader, emp, other));
        assert.deepEqual(await send({ audience: 'team', target: String(team._id) }), are(manager, leader, emp));
        assert.equal(await Notification.countDocuments({ type: 'offer', titleAr: 'إلى staff' }), 0, 'the staff get news, never offers');
    });

    await t.test('one that a restart stopped goes on, and nobody is told twice', async () => {
        const b = await Broadcast.create({ kind: 'news', title: 'نص الطريق', audience: 'customers', people: 2, by: owner._id });
        await Notification.create({ user: s1._id, type: 'news', titleAr: 'نص الطريق', dedupeKey: `broadcast:${b._id}:${s1._id}` });
        await Broadcast.collection.updateOne({ _id: b._id }, { $set: { updatedAt: new Date(Date.now() - 20 * 60e3) } });
        assert.equal(await require('../../modules/crm/broadcastController').resume(), 1);
        assert.deepEqual(await told({ titleAr: 'نص الطريق' }), are(s1, s2));
        assert.equal((await Broadcast.findById(b._id)).status, 'sent');
    });

    await t.test('the app’s page and its file', async () => {
        for (const [lang, to] of [['ar', 'ar'], ['en-US,en', 'en']]) {
            const r = await fetch(`${base}/app`, { redirect: 'manual', headers: { 'Accept-Language': lang } });
            assert.equal(r.headers.get('location'), `/pages/${to}/app.html`);
            assert.equal((await fetch(`${base}/pages/${to}/app.html`)).status, 200);
        }
        const f = await fetch(`${base}/download/nibras.apk`);
        assert.equal(f.status, 200);
        assert.equal(f.headers.get('content-type'), 'application/vnd.android.package-archive');
        assert.match(f.headers.get('content-disposition'), /nibras-9\.8\.7\.apk/);
        assert.equal((await f.arrayBuffer()).byteLength, 3 * 1048576);
        assert.match(await (await fetch(`${base}/sitemap.xml`)).text(), /pages\/ar\/app\.html/);
    });
});
