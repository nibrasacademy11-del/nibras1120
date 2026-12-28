// Every number on the home page and the finance page equals the list its card opens, for the owner and
// the general manager; and the answer to a request leads the person who asked to a page they may open.
// Runs only with TEST_MONGO_URI (a TEST database).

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

test('crm cards and links flow', { skip }, async (t) => {
    process.env.MONGO_URI = TEST_URI;
    process.env.JWT_SECRET = 'integration-' + Math.random();
    // No real emails from tests: empty (not deleted), so loading .env cannot fill them back in
    process.env.EMAIL_USER = '';
    process.env.EMAIL_PASS = '';
    process.env.ADMIN_EMAIL = '';
    process.env.ADMIN_PASSWORD = '';
    const mongoose = require('mongoose');
    const bcrypt = require('bcryptjs');
    const app = require('../../server.js');
    const User = require('../../models/User');
    const Notification = require('../../models/Notification');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const mk = (role) => User.create({ name: `${role} ${tag}`, email: `cl-${role}-${tag}@test.local`, password: hash, role });
    const [admin, gm, emp] = [await mk('super_admin'), await mk('assistant'), await mk('employee')];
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
    const login = async (u) => { const c = client(); assert.equal((await c('POST', '/api/auth/login', { email: u.email, password: pw })).status, 200); return c; };

    try {
        const [a, g, e] = [await login(admin), await login(gm), await login(emp)];
        const ok = (r) => { assert.ok(r.status < 300, `${r.status} ${JSON.stringify(r.data)}`); return r.data; };
        const account = ok(await a('POST', '/api/v2/finance/accounts', { code: `SAR-${tag}`, nameAr: 'خزينة', type: 'cash', currency: 'SAR', allowEmployees: true })).item;
        const customer = ok(await e('POST', '/api/v2/customers', { nameAr: 'عميل الروابط', contact: { phone: `0108${String(Date.now()).slice(-7)}` } })).item;
        const charge = ok(await e('POST', '/api/v2/charges', { customer: customer.id, description: 'رسوم', currency: 'SAR', listAmount: 3000 })).item;
        const pay = async (amount) => ok(await e('POST', '/api/v2/payments', { customer: customer.id, account: account._id, method: 'cash', amount, charge: charge._id })).item;
        const confirm = async (p) => ok(await a('POST', `/api/v2/payments/${p._id}/confirm`, { __v: p.__v }));

        const paid = await pay(500);
        await confirm(paid);
        const paid2 = await pay(200);
        await confirm(paid2);
        await pay(100);   // stays waiting
        ok(await e('POST', `/api/v2/payments/${paid._id}/refunds`, { amount: 50, reason: 'withdrew' }));
        ok(await e('POST', `/api/v2/payments/${paid2._id}/void`, { reason: 'twice' }));
        ok(await e('POST', `/api/v2/charges/${charge._id}/discount`, { amount: 30, reason: 'early' }));
        const day = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
        ok(await e('POST', '/api/v2/leaves', { type: 'annual', from: day, to: day, reason: 'family' }));
        ok(await g('POST', '/api/v2/leaves', { type: 'annual', from: day, to: day, reason: 'mine' }));
        ok(await e('POST', '/api/v2/tasks', { title: 'late', assignee: String(emp._id), dueAt: new Date(Date.now() - 864e5).toISOString() }));
        ok(await e('POST', '/api/v2/complaints', { customer: customer.id, subject: 'x', description: 'y', category: 'service', priority: 'normal', channel: 'phone' }));

        for (const [who, c] of [['owner', a], ['general manager', g]]) {
            await t.test(`${who}: each card counts what its list shows`, async () => {
                const n = who === 'owner' ? ok(await c('GET', '/api/v2/insights')).attention : ok(await c('GET', '/api/v2/dashboard')).attention;
                assert.ok(n.payments >= 1 && n.approvals >= 3 && n.leaves >= 1 && n.tasksOverdue >= 1 && n.complaintsOpen >= 1, JSON.stringify(n));
                assert.equal(n.payments, ok(await c('GET', '/api/v2/payments?status=pending')).total);
                assert.equal(n.approvals, ok(await c('GET', '/api/v2/approvals?status=pending')).items.length);
                assert.equal(n.leaves, ok(await c('GET', '/api/v2/leaves?box=approvals')).items.filter((x) => x.status === 'pending').length);
                assert.equal(n.tasksOverdue, ok(await c('GET', '/api/v2/tasks?status=open&due=overdue')).total);
                assert.equal(n.complaintsOpen, ok(await c('GET', '/api/v2/complaints?status=active')).total);
            });
        }

        await t.test('month close: each check opens the list of exactly what it counted', async () => {
            const { checks } = ok(await a('GET', `/api/v2/finance/periods/${new Date().toISOString().slice(0, 7)}/check`));
            const by = Object.fromEntries(checks.map((c) => [c.id, c]));
            const q = new URLSearchParams(by.pendingPayments.link.split('?')[1]);
            assert.equal(q.get('tab'), 'payments');
            q.delete('tab');
            assert.equal(ok(await a('GET', `/api/v2/payments?${q}`)).total, by.pendingPayments.count);
            assert.match(by.commissionsDue.link, /period=\d{4}-\d{2}$/);
            assert.match(by.expensesNoReceipt.link, /receipt=missing/);
        });

        await t.test('a request names the payment it is about, and its answer opens for the person who asked', async () => {
            const list = ok(await a('GET', '/api/v2/approvals?status=pending')).items;
            for (const [type, link] of [['refund', `/payments/${paid._id}`], ['void_payment', `/payments/${paid2._id}`], ['discount', `/customers/${customer.id}?tab=financial`]]) {
                const x = list.find((i) => i.type === type && i.customer._id === customer.id);
                assert.equal(x.payment, type === 'discount' ? null : link.split('/')[2]);
                ok(await a('POST', `/api/v2/approvals/${x._id}/decide`, { decision: 'reject', note: 'no', __v: x.__v }));
                assert.ok(await Notification.exists({ user: emp._id, type: 'finance_decision', link }), link);
                ok(await e('GET', `/api/v2${link.split('?')[0]}`));
            }
            assert.equal(await Notification.countDocuments({ user: emp._id, link: '/approvals' }), 0);
        });
    } finally {
        await User.updateMany({ email: new RegExp(`cl-.*-${tag}@test.local`) }, { status: 'disabled' });
        server.close();
        await mongoose.disconnect();
    }
});
