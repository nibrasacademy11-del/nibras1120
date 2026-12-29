// The services the phone app needs (25 Dec 2026): opening the website's payment page signed in with
// the cart and the customer's details, the alert for a new account, phones, and a group's conversation.
// Needs TEST_MONGO_URI (a test database, never the live one).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const TEST_URI = process.env.TEST_MONGO_URI;
function liveUri() {
    try { const m = fs.readFileSync(path.join(__dirname, '..', '..', '.env'), 'utf8').match(/^MONGO_URI=(.*)$/m); return m ? m[1].trim() : ''; } catch { return ''; }
}
const skip = !TEST_URI ? 'TEST_MONGO_URI is not set' : TEST_URI === liveUri() ? 'TEST_MONGO_URI is the live database: refusing to run' : false;

test('phone app services', { skip }, async (t) => {
    process.env.MONGO_URI = TEST_URI;
    process.env.JWT_SECRET = 'integration-' + Math.random();
    process.env.EMAIL_USER = ''; process.env.EMAIL_PASS = ''; process.env.ADMIN_EMAIL = ''; process.env.ADMIN_PASSWORD = '';
    process.env.MAIL_CAPTURE = '1';
    const mongoose = require('mongoose');
    const bcrypt = require('bcryptjs');
    const app = require('../../server.js');
    const M = (n) => require(`../../models/${n}`);
    const [User, Customer, Course, Cohort, CohortMember, Notification, DeviceToken] = ['User', 'Customer', 'Course', 'Cohort', 'CohortMember', 'Notification', 'DeviceToken'].map(M);
    await require('../../config/db')();
    // "one alert" rests on a unique index, which a new database is still building when the server answers
    await Promise.all([Notification, DeviceToken, M('GroupRead'), M('ChatBlock')].map((m) => m.init()));
    await M('RateHit').deleteMany({});
    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const person = (role, k) => User.create({ name: `App ${k} Person Three`, email: `app-${k}-${tag}@test.local`, password: hash, role });
    const [owner, desk, emp, a, b, c] = await Promise.all([person('super_admin', 'owner'), person('customer_service', 'desk'), person('employee', 'emp'), person('student', 'a'), person('student', 'b'), person('student', 'c')]);
    const program = await Course.create({ titleAr: `برنامج التطبيق ${tag}`, titleEn: 'App program', slug: `app-${tag}`, type: 'course', specialty: 'test', price: 100, status: 'available' });

    const signIn = async (user) => {
        const r = await fetch(`${base}/api/auth/app/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: user.email, password: pw }) });
        const { token } = await r.json();
        return async (method, url, body) => {
            const form = body instanceof FormData;
            const x = await fetch(base + url, { method, headers: { Authorization: `Bearer ${token}`, ...(body && !form ? { 'Content-Type': 'application/json' } : {}) }, body: form ? body : body ? JSON.stringify(body) : undefined });
            const type = x.headers.get('content-type') || '';
            return { s: x.status, j: type.includes('json') ? await x.json() : Buffer.from(await x.arrayBuffer()), type };
        };
    };
    const file = (user, n, extra = {}) => Customer.create({ customerNo: `T-${tag}-${n}`, internalId: `t-${tag}-${n}`, nameAr: `متدرب رقم ${n} تجربة`, nameEn: `Trainee ${n}`, user: user._id, contact: { phone: `+96650000000${n}`, email: user.email }, ...extra });
    const [ca, cb] = [await file(a, 1), await file(b, 2, { country: 'المملكة العربية السعودية' })];
    await file(c, 3, { country: '', contact: { phone: '+201001234567', email: c.email } });
    const [A, B, C, O, D, E] = await Promise.all([a, b, c, owner, desk, emp].map(signIn));

    t.after(async () => { server.close(); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });

    await t.test('the payment page opens signed in, with the cart and the details', async () => {
        const mine = (await A('GET', '/api/v2/my/checkout')).j;
        assert.deepEqual([mine.nameAr, mine.nameEn, mine.email, mine.phone, mine.country], [ca.nameAr, 'Trainee 1', a.email, '+966500000001', 'السعودية']);
        assert.equal((await B('GET', '/api/v2/my/checkout')).j.country, 'السعودية', 'one name for the country, as in the page’s list');
        assert.equal((await C('GET', '/api/v2/my/checkout')).j.country, 'مصر', 'from the phone number when the file has none');
        assert.equal((await E('GET', '/api/v2/my/checkout')).s, 403);
        const ids = Array.from({ length: 20 }, () => `${new mongoose.Types.ObjectId()}~pdf`).join(',');
        const to = `/pages/ar/checkout.html?from=app&cart=${ids}`;
        const h = await A('POST', '/api/auth/app/handoff', { to });
        const r = await fetch(base + new URL(h.j.url).pathname, { redirect: 'manual' });
        assert.equal(r.headers.get('location'), to, 'a full cart fits');
        const cookie = r.headers.getSetCookie().find((x) => x.startsWith('nibras_token=')).split(';')[0];
        assert.equal((await (await fetch(`${base}/api/v2/my/checkout`, { headers: { Cookie: cookie } })).json()).email, a.email);
        const cfg = await (await fetch(`${base}/api/auth/app/config`)).json();
        assert.deepEqual([cfg.features.checkout, cfg.features.groups, cfg.features.alerts, cfg.features.push, cfg.features.pushIos], [true, true, true, false, false]);
    });

    await t.test('a new account is announced', async () => {
        const reg = (n, phone) => fetch(`${base}/api/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nameAr: 'سعد محمد القحطاني', nameEn: 'Saad Mohammed', phone, email: `new-${n}-${tag}@test.local`, password: pw }) });
        assert.equal((await reg(1, '+966555111222')).status, 201);
        const got = await Notification.find({ type: 'new_account' }).lean();
        assert.deepEqual(got.map((n) => String(n.user)).sort(), [owner._id, desk._id].map(String).sort(), 'those who hand customers out');
        const theirs = await Customer.create({ customerNo: `T-${tag}-9`, internalId: `t-${tag}-9`, nameAr: 'سعد محمد القحطاني', owner: emp._id, contact: { phone: '+966555333444', phoneNorm: require('../../lib/customerData').normalizePhone('+966555333444'), email: '' } });
        assert.equal((await reg(2, '+966555333444')).status, 201);
        const n = await Notification.findOne({ type: 'new_account', user: emp._id }).lean();
        assert.ok(n, 'the employee who already has this person');
        assert.equal(n.link, `/customers/${theirs._id}`);
        assert.ok((await E('GET', '/api/v2/notifications')).j.items.some((x) => x.type === 'new_account'));
    });

    await t.test('phones and a customer’s alerts', async () => {
        const token = `phone-${tag}-0123456789`;
        assert.equal((await A('POST', '/api/v2/me/devices', { token, platform: 'android', off: ['group_message', '$bad'], quiet: true })).s, 200);
        assert.deepEqual([(await DeviceToken.findOne({ token }).lean()).off, (await DeviceToken.findOne({ token }).lean()).quiet], [['group_message'], true]);
        assert.equal((await B('POST', '/api/v2/me/devices', { token })).s, 200);
        const d = await DeviceToken.find({ token }).lean();
        assert.deepEqual([d.length, String(d[0].user), d[0].off.length], [1, String(b._id), 0], 'the phone belongs to who signed in last');
        await A('DELETE', '/api/v2/me/devices', { token });
        assert.equal(await DeviceToken.countDocuments({ token }), 1, 'nobody removes another person’s phone');
        await B('DELETE', '/api/v2/me/devices', { token });
        assert.equal(await DeviceToken.countDocuments({ token }), 0);
        assert.equal((await A('POST', '/api/v2/me/devices', { token: 'x' })).s, 400);
        await Notification.create({ user: a._id, type: 'lecture_reminder', titleAr: 'محاضرتك بعد ساعة', link: '/my-lectures' });
        const mine = (await A('GET', '/api/v2/me/notifications')).j;
        assert.equal(mine.unread, 1);
        await A('POST', '/api/v2/me/notifications/read', { ids: [mine.items[0]._id] });
        assert.equal((await A('GET', '/api/v2/me/notifications')).j.unread, 0);
        assert.equal((await A('GET', '/api/v2/notifications')).s, 403);
    });

    await t.test('a group’s conversation', async () => {
        const g = await Cohort.create({ program: program._id, nameAr: `مجموعة ${tag}`, status: 'running', instructor: 'د. سامي' });
        for (const [x, u] of [[ca, a], [cb, b]]) await CohortMember.create({ cohort: g._id, program: program._id, customer: x._id, customerUser: u._id });
        const at = `/api/v2/my/groups/${g._id}`;
        for (const who of [C, E, D]) assert.equal((await who('GET', `${at}/messages`)).s, 404, 'not for someone outside the group');
        assert.equal((await C('GET', '/api/v2/my/groups')).j.items.length, 0);
        const first = await A('POST', `${at}/messages`, { text: 'السلام عليكم' });
        assert.equal(first.s, 201);
        assert.equal(first.j.name, 'App a', 'two names only');
        assert.equal((await A('POST', `${at}/messages`, { text: '  ' })).s, 400);
        let l = (await B('GET', '/api/v2/my/groups')).j;
        assert.deepEqual([l.items[0].unread, l.items[0].members, l.items[0].last.text], [1, 2, 'السلام عليكم']);
        await new Promise((r) => setTimeout(r, 150));
        await A('POST', `${at}/messages`, { text: 'ثانية' });
        await new Promise((r) => setTimeout(r, 250));
        assert.equal(await Notification.countDocuments({ user: b._id, type: 'group_message' }), 1, 'one alert until they open it');
        const seen = (await B('GET', `${at}/messages`)).j;
        assert.deepEqual(seen.items.map((m) => [m.text, m.mine]), [['السلام عليكم', false], ['ثانية', false]]);
        assert.equal((await B('GET', '/api/v2/my/groups')).j.unread, 0);
        // polls, likes and replies
        const p = await O('POST', `${at}/messages`, { poll: { question: 'متى نراجع؟', options: ['الخميس', 'السبت', ''] } });
        assert.deepEqual([p.s, p.j.staff, p.j.poll.options.length], [201, true, 2]);
        await A('POST', `/api/v2/my/messages/${p.j._id}/vote`, { option: 0 });
        const v = (await A('POST', `/api/v2/my/messages/${p.j._id}/vote`, { option: 1 })).j.poll;
        assert.deepEqual([v.mine, v.total, v.options.map((o) => o.n)], [1, 1, [0, 1]], 'one vote each, which can change');
        assert.equal((await A('POST', `/api/v2/my/messages/${p.j._id}/vote`, { option: 5 })).s, 400);
        assert.equal((await B('POST', `/api/v2/my/messages/${first.j._id}/like`)).j.likes, 1);
        assert.equal((await B('POST', `/api/v2/my/messages/${first.j._id}/like`)).j.likes, 0);
        const re = (await B('POST', `${at}/messages`, { text: 'وعليكم السلام', replyTo: first.j._id })).j;
        assert.equal(re.replyTo.text, 'السلام عليكم');
        // a file: only for the members
        const form = new FormData();
        form.append('file', new Blob([Buffer.from('%PDF-1.4 test')], { type: 'application/pdf' }), 'plan.pdf');
        form.append('fileName', 'خطة المراجعة.pdf');
        const f = await A('POST', `${at}/messages`, form);
        assert.deepEqual([f.s, f.j.file.name], [201, 'خطة المراجعة.pdf']);
        assert.equal((await B('GET', `/api/v2/my/messages/${f.j._id}/file`)).j.toString(), '%PDF-1.4 test');
        assert.equal((await C('GET', `/api/v2/my/messages/${f.j._id}/file`)).s, 404);
        const bad = new FormData(); bad.append('file', new Blob([Buffer.from('<script>')], { type: 'text/html' }), 'x.html');
        assert.equal((await A('POST', `${at}/messages`, bad)).s, 400);
        const info = (await B('GET', at)).j;
        assert.deepEqual([info.files.length, info.members.length, info.members.find((m) => m.me).name], [1, 2, 'متدرب رقم']);
        // reporting and removing
        assert.equal((await B('POST', `/api/v2/my/messages/${first.j._id}/report`)).s, 200);
        assert.deepEqual((await Notification.find({ type: 'group_report' }).lean()).map((n) => String(n.user)), [String(owner._id)], 'only those who can open the conversation are told');
        assert.equal((await B('DELETE', `/api/v2/my/messages/${first.j._id}`)).s, 403);
        assert.equal((await O('GET', `${at}/messages`)).j.items.find((m) => m._id === first.j._id).reports, 1);
        const cut = (await B('GET', `${at}/messages`)).j.now;
        await new Promise((r) => setTimeout(r, 20));
        assert.deepEqual([(await O('DELETE', `/api/v2/my/messages/${first.j._id}`)).j.deleted], [true]);
        const changed = (await B('GET', `${at}/messages?since=${encodeURIComponent(cut)}`)).j.items;
        assert.deepEqual(changed.map((m) => [m._id, m.deleted, m.text]), [[first.j._id, true, undefined]], 'only what changed, without the removed words');
        // the rules, once
        assert.equal((await B('GET', `${at}/messages`)).j.rules, false);
        await B('POST', '/api/v2/my/chat-rules');
        assert.equal((await B('GET', `${at}/messages`)).j.rules, true);
        assert.equal((await O('GET', `${at}/messages`)).j.rules, true, 'not asked of staff');
        // bad words, in a message, a poll and a file's name
        const count = await M('GroupMessage').countDocuments({ cohort: g._id });
        assert.deepEqual([(await A('POST', `${at}/messages`, { text: 'you f.u.c.k' })).j.code, (await A('POST', `${at}/messages`, { poll: { question: 'سؤال', options: ['نعم', 'يا كلب'] } })).j.code], ['BAD_WORDS', 'BAD_WORDS']);
        const rude = new FormData(); rude.append('file', new Blob([Buffer.from('%PDF-1.4 x')], { type: 'application/pdf' }), 'a.pdf'); rude.append('fileName', 'shit.pdf');
        assert.equal((await A('POST', `${at}/messages`, rude)).s, 400);
        assert.equal(await M('GroupMessage').countDocuments({ cohort: g._id }), count);
        // a block: their words are gone for the one who blocked, and only for them
        const ugly = (await A('POST', `${at}/messages`, { text: 'كلام مزعج' })).j;
        const quote = (await O('POST', `${at}/messages`, { text: 'رد الأكاديمية', replyTo: ugly._id })).j;
        await new Promise((r) => setTimeout(r, 200));
        assert.equal((await B('POST', `/api/v2/my/messages/${p.j._id}/block`)).j.code, 'STAFF');
        assert.equal((await A('POST', `/api/v2/my/messages/${ugly._id}/block`)).s, 400, 'not oneself');
        assert.equal((await C('POST', `/api/v2/my/messages/${ugly._id}/block`)).s, 404);
        assert.deepEqual((await B('POST', `/api/v2/my/messages/${ugly._id}/block`)).j, { ok: true, name: 'App a' });
        assert.equal((await O('GET', `${at}/messages`)).j.items.find((m) => m._id === ugly._id).reports, 1, 'the academy is told');
        const mineNow = (await B('GET', `${at}/messages`)).j.items;
        assert.equal(mineNow.some((m) => m.name === 'App a'), false);
        assert.equal(mineNow.find((m) => m._id === quote._id).replyTo, null, 'not in a reply either');
        assert.equal((await B('GET', at)).j.files.length, 0);
        const told = await Notification.countDocuments({ user: b._id, type: 'group_message' });
        await A('POST', `${at}/messages`, { text: 'لا يراها' });
        await new Promise((r) => setTimeout(r, 250));
        assert.equal(await Notification.countDocuments({ user: b._id, type: 'group_message' }), told);
        l = (await B('GET', '/api/v2/my/groups')).j;
        assert.deepEqual([l.unread, l.items[0].last.text], [0, 'رد الأكاديمية']);
        const list = (await B('GET', '/api/v2/my/blocks')).j.items;
        assert.deepEqual(list.map((x) => x.name), ['App a']);
        assert.equal((await A('DELETE', `/api/v2/my/blocks/${list[0]._id}`)).s, 404, 'only by the one who blocked');
        assert.equal((await B('DELETE', `/api/v2/my/blocks/${list[0]._id}`)).s, 200);
        assert.equal((await B('GET', `${at}/messages`)).j.items.some((m) => m._id === ugly._id), true);
        // stopped from writing, by whoever runs the groups
        assert.equal((await B('POST', `/api/v2/my/messages/${ugly._id}/stop`)).s, 403);
        assert.equal((await O('POST', `/api/v2/my/messages/${ugly._id}/stop`)).s, 200);
        assert.equal((await A('POST', `${at}/messages`, { text: 'محاولة' })).j.code, 'STOPPED');
        assert.equal((await A('GET', `${at}/messages`)).j.stopped, true);
        assert.equal((await B('GET', at)).j.stopped, undefined, 'members are not told who');
        const st = (await O('GET', at)).j.stopped;
        assert.deepEqual(st.map((x) => x.name), ['App a']);
        assert.equal((await B('POST', `${at}/allow`, { person: st[0]._id })).s, 404);
        assert.equal((await O('POST', `${at}/allow`, { person: st[0]._id })).s, 200);
        assert.equal((await A('POST', `${at}/messages`, { text: 'شكراً' })).s, 201);
        // muted: no alert
        await B('POST', `${at}/mute`, { muted: true });
        const before = await Notification.countDocuments({ user: b._id, type: 'group_message' });
        await A('POST', `${at}/messages`, { text: 'ثالثة' });
        await new Promise((r) => setTimeout(r, 250));
        assert.equal(await Notification.countDocuments({ user: b._id, type: 'group_message' }), before);
        // someone taken out of the group is out of its conversation
        await CohortMember.updateOne({ cohort: g._id, customer: cb._id }, { $set: { status: 'removed' } });
        assert.equal((await B('GET', `${at}/messages`)).s, 404);
    });
});
