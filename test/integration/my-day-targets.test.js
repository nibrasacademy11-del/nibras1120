// (24 Dec 2026) «شغل النهارده»: each customer once with every reason, and off the list once reached.
// The monthly targets: only the owner and the general manager set them, what was reached is counted.
// Needs TEST_MONGO_URI.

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

test('my day and the monthly targets', { skip }, async (t) => {
    Object.assign(process.env, { MONGO_URI: TEST_URI, JWT_SECRET: `integration-${Math.random()}`, EMAIL_USER: '', EMAIL_PASS: '', ADMIN_EMAIL: '', ADMIN_PASSWORD: '', MAIL_CAPTURE: '1' });
    const mongoose = require('mongoose');
    const bcrypt = require('bcryptjs');
    const app = require('../../server.js');
    const { ObjectId } = mongoose.Types;
    const User = require('../../models/User');
    const Customer = require('../../models/Customer');
    const Inquiry = require('../../models/Inquiry');
    const Employee = require('../../models/Employee');
    const Enrollment = require('../../models/Enrollment');
    const Lecture = require('../../models/Lecture');
    const Task = require('../../models/Task');
    const Team = require('../../models/Team');
    const F = require('../../models/finance');
    const day = require('../../lib/cairoDay');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const n = String(Date.now()).slice(-7);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const DAY = 864e5;
    const mk = (role, i = '') => User.create({ name: `${role}${i} ${tag}`, email: `md-${role}${i}-${tag}@test.local`, password: hash, role, refCode: `${role.slice(0, 2)}${i}${n}`.toLowerCase() });
    const client = async (u) => {
        const jar = {};
        const call = async (method, url, body) => {
            const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') }, body: body ? JSON.stringify(body) : undefined });
            for (const c of res.headers.getSetCookie()) { const [pair] = c.split(';'); const i = pair.indexOf('='); jar[pair.slice(0, i)] = pair.slice(i + 1); }
            return { status: res.status, data: await res.json().catch(() => null) };
        };
        assert.equal((await call('POST', '/api/auth/login', { email: u.email, password: pw })).status, 200);
        return call;
    };
    let no = 0;
    const file = (owner, over = {}) => Customer.create({ internalId: `md-${n}-${++no}`, customerNo: `MD-${n}-${no}`, nameAr: `عميل ${no} ${tag}`, status: 'customer', source: 'website', owner: owner._id, registeredAt: new Date(Date.now() - 20 * DAY), lastContactAt: new Date(Date.now() - DAY), contact: { phone: `+96650${n}${no}` }, ...over });
    const charge = (c, installments) => F.Charge.collection.insertOne({ chargeNo: `CH-${n}-${++no}`, customer: c._id, description: 'برنامج', currency: 'SAR', amount: 1000, discount: 0, netAmount: installments.reduce((a, x) => a + x.amount, 0), installments, status: 'active', owner: c.owner, chargedAt: new Date(), createdAt: new Date(), updatedAt: new Date(), __v: 0 });

    try {
        const [owner, gm, lead, cs, emp, emp2] = [await mk('super_admin'), await mk('assistant'), await mk('team_leader'), await mk('customer_service'), await mk('employee'), await mk('employee', 2)];
        const team = await Team.create({ nameAr: `فريق ${tag}`, leader: lead._id });
        for (const u of [lead, emp, emp2, cs]) await Employee.create({ user: u._id, employeeNo: `E-${n}-${++no}`, nameAr: u.name, team: u === cs || u === emp2 ? null : team._id });
        const [o, g, l, s, e, e2] = [await client(owner), await client(gm), await client(lead), await client(cs), await client(emp), await client(emp2)];

        const wrote = await file(emp, { lastInboundAt: new Date(), lastContactAt: new Date(Date.now() - 3 * DAY) });
        await Inquiry.create({ name: wrote.nameAr, phone: wrote.contact.phone, message: 'عايز أعرف الميعاد', customer: wrote._id });
        const late = await file(emp);
        await charge(late, [{ no: 1, amount: 400, dueDate: new Date(Date.now() - 5 * DAY) }, { no: 2, amount: 600, dueDate: new Date(Date.now() + 2 * DAY) }]);
        const far = await file(emp);
        await charge(far, [{ no: 1, amount: 500, dueDate: new Date(Date.now() + 20 * DAY) }]);
        const fresh = await file(emp, { status: 'lead', lastContactAt: null, registeredAt: new Date() });
        const task = await Task.create({ title: 'كلّمه تاني', kind: 'follow_up', customer: late._id, assignee: emp._id, createdBy: emp._id, dueAt: new Date(Date.now() - 3600e3) });
        await Task.create({ title: 'رتّب الورق', assignee: emp._id, createdBy: emp._id, dueAt: new Date(Date.now() - 3600e3) });
        await file(emp2, { status: 'lead', lastContactAt: null });
        const kinds = (d) => Object.fromEntries(d.items.map((x) => [String(x.id), x.reasons.map((r) => r.kind)]));

        await t.test('an employee sees their own customers once, the most pressing first, and nobody else\'s', async () => {
            const { data } = await e('GET', '/api/v2/my-day');
            assert.deepEqual(kinds(data), { [wrote._id]: ['waiting'], [late._id]: ['overdue', 'followup', 'soon'], [fresh._id]: ['fresh'] });
            assert.deepEqual(data.items.map((x) => String(x.id)), [wrote, late, fresh].map((c) => String(c._id)));
            assert.equal(data.items[0].reasons[0].text, 'عايز أعرف الميعاد');
            assert.deepEqual(data.items[1].reasons[0].amounts, [{ currency: 'SAR', amount: 400 }]);
            assert.deepEqual(data.items[1].reasons[2].amounts, [{ currency: 'SAR', amount: 600 }]);
            assert.deepEqual(data.tasks.map((x) => x.title), ['رتّب الورق']);
            assert.equal(data.lectures, undefined);
            assert.equal(data.desk, undefined);
        });

        await t.test('reaching them takes them off; a payment waiting for confirmation is not asked for again', async () => {
            for (const c of [wrote, fresh]) assert.equal((await e('POST', `/api/v2/customers/${c._id}/communications`, { channel: 'call', outcome: 'reached' })).status, 201);
            assert.equal((await e('PUT', `/api/v2/tasks/${task._id}`, { __v: task.__v, status: 'done' })).status, 200);
            assert.deepEqual(kinds((await e('GET', '/api/v2/my-day')).data), { [late._id]: ['overdue', 'soon'] });
            const ch = await F.Charge.findOne({ customer: late._id }).lean();
            await F.Payment.collection.insertOne({ receiptNo: `W-${n}`, customer: late._id, charge: ch._id, method: 'bank', amount: 400, chargeAmount: 400, currency: 'SAR', paidAt: new Date(), period: day.monthKey(), status: 'pending', collectedBy: emp._id });
            assert.deepEqual(kinds((await e('GET', '/api/v2/my-day')).data), { [late._id]: ['soon'] });
        });

        await t.test('customer service sees the desk and today\'s lectures; the general manager sees the lectures', async () => {
            const program = new ObjectId();
            const { from } = day.dayRange();
            await Lecture.create({ program, titleAr: 'محاضرة النهارده', startsAt: new Date(from.getTime() + 15 * 3600e3) });
            await Lecture.create({ program, titleAr: 'محاضرة بكرة', startsAt: new Date(from.getTime() + 40 * 3600e3) });
            const c = (await s('GET', '/api/v2/my-day')).data;
            assert.deepEqual(Object.keys(c.desk).sort(), ['complaints', 'dataRequests', 'webOrders']);
            for (const d of [c, (await g('GET', '/api/v2/my-day')).data]) assert.deepEqual(d.lectures.map((x) => x.titleAr), ['محاضرة النهارده']);
        });

        await t.test('only the owner and the general manager set targets, with real numbers, never for a month that is over', async () => {
            const month = day.monthKey();
            for (const c of [l, s, e]) {
                assert.equal((await c('GET', '/api/v2/targets')).status, 403);
                assert.equal((await c('PUT', '/api/v2/targets', { month, user: String(emp._id), amount: 1 })).status, 403);
            }
            for (const bad of [{ amount: -1 }, { amount: 'x' }, { customers: 1.5 }, { amount: 5, currency: 'S' }]) assert.equal((await o('PUT', '/api/v2/targets', { month, user: String(emp._id), ...bad })).status, 400);
            assert.equal((await o('PUT', '/api/v2/targets', { month, amount: 5 })).status, 400);
            assert.equal((await o('PUT', '/api/v2/targets', { month, user: String(owner._id), amount: 5 })).status, 400);
            assert.equal((await o('PUT', '/api/v2/targets', { month: day.addMonths(month, -1), user: String(emp._id), amount: 5 })).status, 400);
        });

        await t.test('what was reached is counted: confirmed money less refunds, and customers once each', async () => {
            const month = day.monthKey();
            const pay = (over) => F.Payment.collection.insertOne({ receiptNo: `P-${n}-${++no}`, customer: late._id, method: 'cash', amount: 1000, chargeAmount: 0, currency: 'SAR', paidAt: new Date(), period: month, status: 'confirmed', collectedBy: emp._id, team: team._id, refundedAmount: 0, ...over });
            await pay({ refundedAmount: 200 });
            await pay({ status: 'pending' });
            await pay({ currency: 'EGP', amount: 50 });
            await pay({ paidAt: new Date(day.monthRange(month).from.getTime() - 1000) });
            const enrol = (c, over = {}) => Enrollment.collection.insertOne({ enrollmentNo: `EN-${n}-${++no}`, customer: c._id, program: new ObjectId(), programTitleAr: 'x', status: 'active', owner: emp._id, team: team._id, enrolledAt: new Date(), modules: [], ...over });
            await enrol(late); await enrol(late); await enrol(wrote); await enrol(fresh, { status: 'cancelled' });
            const r = await g('PUT', '/api/v2/targets', { month, user: String(emp._id), amount: 1600, currency: 'SAR', customers: 4 });
            assert.equal(r.status, 200);
            assert.deepEqual([r.data.item.collected, r.data.item.amountPercent, r.data.item.reachedCustomers, r.data.item.customersPercent, r.data.item.others], [800, 50, 2, 50, [{ currency: 'EGP', amount: 50 }]]);
            assert.equal((await o('PUT', '/api/v2/targets', { month, team: String(team._id), amount: 400, currency: 'SAR' })).data.item.amountPercent, 200);
            const mine = (await e('GET', '/api/v2/my-day')).data.target;
            assert.deepEqual([mine.me.amountPercent, mine.teams.length, mine.members.length], [50, 0, 0]);
            const lead1 = (await l('GET', '/api/v2/my-day')).data.target;
            assert.deepEqual([lead1.me, lead1.teams[0].amountPercent, lead1.members.map((x) => String(x.id))], [null, 200, [String(emp._id)]]);
            assert.equal((await e2('GET', '/api/v2/my-day')).data.target.me, null);
        });

        await t.test('copying last month\'s targets never touches one already set; zero removes a target', async () => {
            const month = day.monthKey();
            const next = day.addMonths(month, 1);
            assert.equal((await o('PUT', '/api/v2/targets', { month: next, user: String(emp._id), customers: 9 })).status, 200);
            assert.equal((await o('POST', '/api/v2/targets/copy', { month: next })).data.copied, 1);
            const list = (await o('GET', `/api/v2/targets?month=${next}`)).data;
            assert.equal(list.people.find((x) => String(x.id) === String(emp._id)).customers, 9);
            assert.equal(list.teams.find((x) => String(x.id) === String(team._id)).amount, 400);
            assert.ok(!list.people.some((x) => [owner, gm].some((u) => String(u._id) === String(x.id))));
            await o('PUT', '/api/v2/targets', { month: next, user: String(emp._id), amount: '', customers: '' });
            assert.equal(await require('../../models/Target').countDocuments({ month: next, user: emp._id }), 0);
        });
    } finally {
        server.close();
        await mongoose.disconnect();
    }
});
