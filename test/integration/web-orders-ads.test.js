// (23 Dec 2026) What customers send from the website is a list of its own: whoever hands them out is
// told, contacting the customer answers it, and a message no longer counts as if staff had called.
// The advertisements: a link for each, who came through it, what it cost. A course sold with a PDF
// certificate never waits for a paper one. Needs TEST_MONGO_URI.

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

test('website requests and advertisements', { skip }, async (t) => {
    Object.assign(process.env, { MONGO_URI: TEST_URI, JWT_SECRET: `integration-${Math.random()}`, EMAIL_USER: '', EMAIL_PASS: '', ADMIN_EMAIL: '', ADMIN_PASSWORD: '', MAIL_CAPTURE: '1' });
    const mongoose = require('mongoose');
    const bcrypt = require('bcryptjs');
    const app = require('../../server.js');
    const User = require('../../models/User');
    const Customer = require('../../models/Customer');
    const Course = require('../../models/Course');
    const Inquiry = require('../../models/Inquiry');
    const Notification = require('../../models/Notification');
    const AdLink = require('../../models/AdLink');
    const Enrollment = require('../../models/Enrollment');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const n = String(Date.now()).slice(-7);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const mk = (role) => User.create({ name: `${role} ${tag}`, email: `wo-${role}-${tag}@test.local`, password: hash, role, refCode: `${role.slice(0, 2)}${n}`.toLowerCase() });
    const client = () => {
        const jar = {};
        return async (method, url, body, headers = {}) => {
            const res = await fetch(base + url, { method, redirect: 'manual', headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (test)', Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '), ...headers }, body: body ? JSON.stringify(body) : undefined });
            for (const c of res.headers.getSetCookie()) { const [pair] = c.split(';'); const i = pair.indexOf('='); jar[pair.slice(0, i)] = pair.slice(i + 1); }
            let data = null;
            try { data = await res.json(); } catch { data = null; }
            return { status: res.status, data, to: res.headers.get('location'), jar };
        };
    };
    const login = async (u) => { const c = client(); assert.equal((await c('POST', '/api/auth/login', { email: u.email, password: pw })).status, 200); return c; };
    const fileOf = (phone) => Customer.findOne({ 'contact.phoneNorm': require('../../lib/customerData').normalizePhone(phone) }).lean();

    try {
        const [owner, gm, cs, emp] = [await mk('super_admin'), await mk('assistant'), await mk('customer_service'), await mk('employee')];
        const course = await Course.create({ titleAr: `دورة بشهادتين ${tag}`, slug: `wo-${tag}`, type: 'course', specialty: 'business', price: 1200, pdfPrice: 800, currency: 'SAR', status: 'available' });
        const [o, g, s, e] = [await login(owner), await login(gm), await login(cs), await login(emp)];
        const form = (i, over = {}) => ({ nameAr: 'سارة خالد محمد العتيبي', nameEn: 'sara khaled mohammed alotaibi', email: `f${i}-${tag}@test.local`, phone: `+9665${n}${i}`, courseId: String(course._id), nationality: 'السعودية', job: 'محاسبة', address: 'الرياض', ...over });
        let ad;

        await t.test('a link for an advertisement: only the owner and the general manager, only this website', async () => {
            for (const c of [s, e]) assert.equal((await c('GET', '/api/v2/ads')).status, 403);
            assert.equal((await o('POST', '/api/v2/ads', { name: '', platform: 'facebook' })).status, 400);
            assert.equal((await o('POST', '/api/v2/ads', { name: 'x', target: 'https://evil.example/a' })).status, 400);
            assert.equal((await o('POST', '/api/v2/ads', { name: 'x', target: '//evil.example' })).status, 400);
            const r = await g('POST', '/api/v2/ads', { name: `إعلان ${tag}`, platform: 'tiktok', target: 'https://www.nibras-ac.com/pages/ar/application.html' });
            assert.equal(r.status, 201);
            ad = await AdLink.findById(r.data.item.id).lean();
            assert.equal(ad.target, '/pages/ar/application.html');
        });

        await t.test('opening it counts a person once, never a robot, and passes the platform\'s marks on', async () => {
            const v = client();
            const r = await v('GET', `/a/${ad.code}?ttclid=1`);
            assert.deepEqual([r.status, r.to], [302, '/pages/ar/application.html?ttclid=1']);
            await v('GET', `/a/${ad.code}`);
            await client()('GET', `/a/${ad.code}`, null, { 'User-Agent': 'facebookexternalhit/1.1' });
            assert.equal((await AdLink.findById(ad._id).lean()).visits, 1);
            assert.equal((await client()('GET', '/a/nothere')).to, '/');
            // the form sent by the same visitor
            assert.equal((await v('POST', '/api/inquiries/application', form(1))).status, 201);
            const c = await fileOf(form(1).phone);
            assert.deepEqual([String(c.ad.link), c.ad.name, c.source], [String(ad._id), ad.name, 'tiktok']);
            assert.equal(String((await Inquiry.findOne({ customer: c._id }).lean()).ad.link), String(ad._id));
        });

        await t.test('an address with utm marks is recognised too, and does not replace the academy\'s link', async () => {
            const v = client();
            await v('GET', `/?utm_source=ig&utm_campaign=story-${tag}`);
            await v('POST', '/api/inquiries/application', form(2));
            const c = await fileOf(form(2).phone);
            assert.deepEqual([c.ad.link, c.ad.name, c.ad.platform, c.source], [null, `story-${tag}`, 'instagram', 'instagram']);
            const w = client();
            await w('GET', `/a/${ad.code}`);
            await w('GET', '/?utm_source=facebook&utm_campaign=other');
            await w('POST', '/api/inquiries/application', form(3));
            assert.equal(String((await fileOf(form(3).phone)).ad.link), String(ad._id));
        });

        await t.test('the request waits in the list, and whoever hands customers out is told once', async () => {
            const i = await Inquiry.findOne({ email: form(1).email }).lean();
            for (const u of [owner, gm, cs]) assert.equal(await Notification.countDocuments({ user: u._id, dedupeKey: `order:${i._id}:${u._id}` }), 1);
            assert.equal(await Notification.countDocuments({ user: emp._id }), 0);
            assert.equal((await e('GET', '/api/v2/web-orders')).status, 403);
            const list = (await s('GET', `/api/v2/web-orders?q=${encodeURIComponent(form(1).email)}`)).data;
            assert.equal(list.total, 1);
            assert.deepEqual([list.items[0].kind, list.items[0].status, list.items[0].ad.name, list.items[0].customer.owner, list.items[0].application.job], ['application', 'New', ad.name, null, 'محاسبة']);
            assert.equal((await s('GET', '/api/v2/web-orders?kind=order')).data.items.filter((x) => x.email === form(1).email).length, 0);
            assert.ok((await o('GET', '/api/v2/insights')).data.attention.webOrders >= 3);
        });

        await t.test('writing is not a contact by staff; contacting them answers the request', async () => {
            let c = await fileOf(form(1).phone);
            assert.equal(c.lastContactAt || null, null);
            assert.ok(c.lastInboundAt);
            const waiting = (await o('GET', '/api/v2/customers?list=waiting&limit=100')).data.items.map((x) => x.customerNo);
            assert.ok(waiting.includes(c.customerNo));
            const sent = await s('POST', `/api/v2/customers/${c._id}/communications`, { channel: 'whatsapp', summary: 'رد على الاستمارة', outcome: 'reached' });
            assert.equal(sent.status, 201);
            c = await fileOf(form(1).phone);
            assert.ok(c.lastContactAt);
            const i = await Inquiry.findOne({ customer: c._id }).lean();
            assert.deepEqual([i.status, String(i.handledBy)], ['Replied', String(cs._id)]);
            assert.ok(!(await o('GET', '/api/v2/customers?list=waiting&limit=100')).data.items.some((x) => x.customerNo === c.customerNo));
            // the status by hand, too
            const other = await Inquiry.findOne({ email: form(2).email }).lean();
            assert.equal((await s('PUT', `/api/v2/web-orders/${other._id}`, { status: 'nonsense' })).status, 400);
            assert.equal((await s('PUT', `/api/v2/web-orders/${other._id}`, { status: 'Closed' })).status, 200);
            assert.equal((await e('PUT', `/api/v2/web-orders/${other._id}`, { status: 'New' })).status, 403);
        });

        await t.test('what the advertisement brought and what a customer cost', async () => {
            assert.equal((await o('POST', `/api/v2/ads/${ad._id}/spend`, { amount: -5, currency: 'SAR' })).status, 400);
            assert.equal((await o('POST', `/api/v2/ads/${ad._id}/spend`, { amount: 300, currency: 'SAR' })).status, 201);
            const row = (await o('GET', '/api/v2/ads')).data.items.find((a) => a.id === String(ad._id));
            assert.deepEqual([row.requests, row.customers, row.spend, row.perCustomer], [2, 2, [{ currency: 'SAR', amount: 300 }], { currency: 'SAR', amount: 150 }]);
            assert.equal((await o('GET', `/api/v2/customers?ad=${ad._id}&limit=50`)).data.total, 2);
            // a new name reaches the customers it brought
            assert.equal((await o('PUT', `/api/v2/ads/${ad._id}`, { name: `جديد ${tag}` })).status, 200);
            assert.equal((await fileOf(form(1).phone)).ad.name, `جديد ${tag}`);
            assert.equal((await o('DELETE', `/api/v2/ads/${ad._id}/spend/${row.entries[0].id}`)).status, 200);
        });

        await t.test('a PDF buyer is enrolled with a PDF certificate, and a chosen one can be changed', async () => {
            const v = client();
            const order = { name: 'عميل الشهادة', phone: `+9665${n}7`, email: `pdf-${tag}@test.local`, country: 'السعودية', courseIds: [String(course._id)], pdfIds: [String(course._id)] };
            assert.equal((await v('POST', '/api/inquiries/enrollment', order)).status, 201);
            const c = await fileOf(order.phone);
            const r = await o('POST', '/api/v2/enrollments', { customer: String(c._id), program: String(course._id) });
            assert.equal(r.status, 201);
            let en = await Enrollment.findById(r.data.item._id).lean();
            assert.equal(en.certificateDelivery, 'pdf');
            const up = await o('PUT', `/api/v2/enrollments/${en._id}`, { __v: en.__v, certificateDelivery: 'delivery', reason: 'دفع الفرق' });
            assert.equal(up.status, 200);
            en = await Enrollment.findById(en._id).lean();
            assert.equal(en.certificateDelivery, 'delivery');
        });
    } finally {
        server.close();
        await mongoose.disconnect();
    }
});
