// (24 Dec 2026) Transfer receipts sent from the website: only the order's own page or the customer can
// send one, only whoever collects from that customer sees it, and it closes when the payment is
// recorded. And the new analytics count what they say they count. Needs TEST_MONGO_URI.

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

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test('transfer receipts and the deeper analytics', { skip }, async (t) => {
    Object.assign(process.env, { MONGO_URI: TEST_URI, JWT_SECRET: `integration-${Math.random()}`, EMAIL_USER: '', EMAIL_PASS: '', ADMIN_EMAIL: '', ADMIN_PASSWORD: '', MAIL_CAPTURE: '1' });
    const mongoose = require('mongoose');
    const bcrypt = require('bcryptjs');
    const app = require('../../server.js');
    const { ObjectId } = mongoose.Types;
    const m = (x) => require(`../../models/${x}`);
    const [User, Customer, Employee, Enrollment, Course, Inquiry, Notification, TransferReceipt, Communication, LectureRating, Lecture, QuizAttempt] = ['User', 'Customer', 'Employee', 'Enrollment', 'Course', 'Inquiry', 'Notification', 'TransferReceipt', 'Communication', 'LectureRating', 'Lecture', 'QuizAttempt'].map(m);
    const F = require('../../models/finance');
    const deeper = require('../../modules/reports/deeper');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const n = String(Date.now()).slice(-7);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const DAY = 864e5;
    const mk = (role, i = '') => User.create({ name: `${role}${i} ${tag}`, email: `tr-${role}${i}-${tag}@test.local`, password: hash, role, emailVerifiedAt: new Date(), ...(role === 'user' ? {} : { refCode: `${role.slice(0, 2)}${i}${n}`.toLowerCase() }) });
    const client = async (u) => {
        const jar = {};
        const call = async (method, url, body) => {
            const form = body instanceof FormData;
            const res = await fetch(base + url, { method, headers: { ...(form ? {} : { 'Content-Type': 'application/json' }), Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') }, body: form ? body : body ? JSON.stringify(body) : undefined });
            for (const c of res.headers.getSetCookie()) { const [pair] = c.split(';'); const i = pair.indexOf('='); jar[pair.slice(0, i)] = pair.slice(i + 1); }
            const type = res.headers.get('content-type') || '';
            return { status: res.status, type, data: type.includes('json') ? await res.json().catch(() => null) : null, size: type.includes('json') ? 0 : (await res.arrayBuffer()).byteLength };
        };
        if (u) assert.equal((await call('POST', '/api/auth/login', { email: u.email, password: pw })).status, 200);
        return call;
    };
    const picture = (extra = {}, bytes = PNG, type = 'image/png') => { const f = new FormData(); f.append('file', new Blob([bytes], { type }), 'x.png'); for (const [k, v] of Object.entries(extra)) f.append(k, v); return f; };
    const other = (i) => Buffer.concat([PNG, Buffer.from(String(i))]);
    let no = 0;
    const file = (owner, over = {}) => Customer.create({ internalId: `tr-${n}-${++no}`, customerNo: `TR-${n}-${no}`, nameAr: `عميل ${no} ${tag}`, status: 'customer', source: 'website', owner: owner ? owner._id : null, registeredAt: new Date(), lastContactAt: new Date(), contact: { phone: `+96655${n}${no}` }, ...over });
    const course = (over) => Course.create({ titleAr: `برنامج ${++no}`, titleEn: `Program ${no}`, slug: `tr-${tag}-${no}`, type: 'course', specialty: 'إدارة', specialtyKey: 'leadership', price: 1200, currency: 'SAR', status: 'available', duration: 'شهر', ...over });

    try {
        const [owner, gm, emp, emp2, person] = [await mk('super_admin'), await mk('assistant'), await mk('employee'), await mk('employee', 2), await mk('user')];
        for (const u of [emp, emp2]) await Employee.create({ user: u._id, employeeNo: `E-${n}-${++no}`, nameAr: u.name });
        const [o, g, e, e2, p, visitor] = [await client(owner), await client(gm), await client(emp), await client(emp2), await client(person), await client(null)];
        const prog = await course({});
        const account = await F.FinanceAccount.create({ nameAr: 'بنك', code: `B${n}`, type: 'bank', currency: 'SAR', active: true, allowEmployees: true });
        const order = async () => (await visitor('POST', '/api/inquiries/enrollment', { name: 'سالم أحمد علي', phone: `+96650${n}`, email: `s${tag}@test.local`, country: 'KSA', courseIds: [String(prog._id)], paymentMethod: 'bank' })).data;

        await t.test('the order page may send up to three receipts for its own order, and nothing else', async () => {
            const { receiptToken: token } = await order();
            assert.ok(token);
            assert.equal((await visitor('POST', '/api/inquiries/receipt', picture({}))).status, 403);
            assert.equal((await visitor('POST', '/api/inquiries/receipt', picture({ token: `${token}x` }))).status, 403);
            assert.equal((await visitor('POST', '/api/inquiries/receipt', picture({ token }, Buffer.from('<script>'), 'image/png'))).status, 400);
            assert.equal((await visitor('GET', '/api/v2/my/receipts')).status, 401);
            assert.equal((await visitor('POST', '/api/inquiries/receipt', picture({ token, amount: '4000 ريال' }))).status, 201);
            assert.equal((await visitor('POST', '/api/inquiries/receipt', picture({ token }))).status, 201);   // the same picture again
            const i = await Inquiry.findOne({ phone: new RegExp(n) }).lean();
            assert.equal(i.country, 'السعودية');
            assert.equal(await TransferReceipt.countDocuments({ inquiry: i._id }), 1);
            for (const k of [1, 2]) assert.equal((await visitor('POST', '/api/inquiries/receipt', picture({ token }, other(k)))).status, 201);
            assert.equal((await visitor('POST', '/api/inquiries/receipt', picture({ token }, other(3)))).status, 429);
            const r = await TransferReceipt.findOne({ inquiry: i._id }).lean();
            assert.equal(String(r.customer), String(i.customer));
            assert.equal(r.amountText, '4000 ريال');
            assert.ok(await Notification.exists({ user: gm._id, type: 'transfer_receipt' }));
            await TransferReceipt.deleteMany({ inquiry: i._id });
        });

        let mine;
        await t.test('a customer sends one from their page; only their employee and the management see it', async () => {
            mine = await file(emp, { user: person._id });
            assert.equal((await p('POST', '/api/v2/my/receipts', picture({ amount: '500' }))).status, 201);
            assert.deepEqual((await p('GET', '/api/v2/my/receipts')).data.items.map((x) => [x.status, x.amount]), [['waiting', '500']]);
            assert.equal((await p('GET', '/api/v2/transfer-receipts')).status, 403);
            const seen = (await e('GET', '/api/v2/transfer-receipts')).data;
            assert.deepEqual(seen.items.map((x) => String(x.customer.id)), [String(mine._id)]);
            assert.deepEqual((await e2('GET', '/api/v2/transfer-receipts')).data.items, []);
            const f = await e('GET', `/api/v2/transfer-receipts/${seen.items[0].id}/file`);
            assert.deepEqual([f.status, f.type, f.size], [200, 'image/png', PNG.length]);
            assert.equal((await e2('GET', `/api/v2/transfer-receipts/${seen.items[0].id}/file`)).status, 404);
            assert.equal((await e2('POST', `/api/v2/transfer-receipts/${seen.items[0].id}/reject`, { reason: 'مش واضح' })).status, 404);
            assert.deepEqual((await e('GET', '/api/v2/my-day')).data.items.map((x) => x.reasons[0].kind), ['receipt']);
            for (const c of [o, g]) assert.equal((await c('GET', '/api/v2/transfer-receipts')).data.waiting, 1);
        });

        await t.test('it closes once with the payment; a rejected one tells the customer why', async () => {
            const [r] = (await o('GET', '/api/v2/transfer-receipts')).data.items;
            const stranger = await file(emp2);
            const pay = (customer) => o('POST', '/api/v2/payments', { customer: String(customer), account: String(account._id), method: 'bank_transfer', amount: 500, paidAt: new Date().toISOString(), receipt: r.id });
            assert.equal((await pay(stranger._id)).status, 409);
            const paid = await pay(mine._id);
            assert.equal(paid.status, 201);
            assert.equal((await pay(mine._id)).status, 409);
            assert.equal(await F.Payment.countDocuments({ customer: { $in: [mine._id, stranger._id] } }), 1);
            const done = await TransferReceipt.findById(r.id).lean();
            assert.deepEqual([done.status, String(done.payment)], ['recorded', String(paid.data.item._id)]);
            assert.equal((await p('POST', '/api/v2/my/receipts', picture({}, other(9)))).status, 201);
            const [again] = (await e('GET', '/api/v2/transfer-receipts')).data.items;
            assert.equal((await e('POST', `/api/v2/transfer-receipts/${again.id}/reject`, { reason: '' })).status, 400);
            assert.equal((await e('POST', `/api/v2/transfer-receipts/${again.id}/reject`, { reason: 'الصورة مش واضحة' })).status, 200);
            assert.equal((await p('GET', '/api/v2/my/receipts')).data.items[0].reason, 'الصورة مش واضحة');
        });

        await t.test('money expected by month, and how old the late money is', () => {
            const now = new Date('2026-12-24T10:00:00Z');
            const row = (customerId, remaining, days, currency = 'SAR') => ({ customerId, remaining, currency, dueDate: days === null ? null : new Date(now.getTime() + days * DAY), late: days !== null && days < 0, daysLate: days < 0 ? -days : 0 });
            const r = deeper.receivables([row('a', 100, 2), row('b', 200, 20), row('b', 50, 400), row('a', 10, -5), row('a', 20, -45), row('b', 30, -90), row('c', 40, -91), row('a', 7, null), row('a', 9, 1, 'EGP')], now);
            assert.deepEqual(r.expected.SAR.byMonth.filter((x) => x.v), [{ d: '2026-12', v: 100 }, { d: '2027-01', v: 200 }]);
            assert.deepEqual([r.expected.SAR.later, r.noDate.SAR, r.expected.EGP.byMonth[0].v], [50, 7, 9]);
            assert.deepEqual(r.late.SAR.map((x) => [x.key, x.amount, x.customers]), [['d30', 10, 1], ['d60', 20, 1], ['more', 70, 2]]);
        });

        await t.test('answer speed, ratings, countries and who suits the next program', async () => {
            const old = { from: new Date('2020-01-01'), to: new Date('2020-01-31') };
            const at = (d, h) => new Date(Date.UTC(2020, 0, d, h));
            const c1 = await file(emp, { country: 'KSA', identity: { nationality: 'مصري' }, contact: { phone: '1', job: 'محاسب' }, registeredAt: at(3, 1) });
            const c2 = await file(emp, { country: 'المملكة العربية السعودية', identity: { nationality: 'Egypt' }, contact: { phone: '2', job: 'محاسب ' }, registeredAt: at(4, 1) });
            const wrote = (c, d, h) => Inquiry.collection.insertOne({ name: 'x', phone: '1', message: 'x', status: 'New', customer: c._id, createdAt: at(d, h) });
            await wrote(c1, 3, 1); await wrote(c2, 4, 1); await wrote(c2, 9, 1);
            await Communication.create({ customer: c1._id, channel: 'call', direction: 'outbound', by: emp._id, at: at(3, 3), summary: 'x' });
            await Communication.create({ customer: c2._id, channel: 'call', direction: 'outbound', by: emp._id, at: at(4, 7), summary: 'x' });
            const r = await deeper.replies(old.from, old.to);
            assert.deepEqual([r.sent, r.waiting, r.medianHours], [3, 1, 4]);
            assert.deepEqual(r.people.map((x) => [String(x.id), x.answered, x.waiting, x.withinDay]), [[String(emp._id), 2, 1, 100]]);
            const who = await deeper.profile({ registeredAt: { $gte: old.from, $lte: old.to } });
            assert.deepEqual([who.countries.map((x) => [x.key, x.n]), who.nationalities.map((x) => [x.key, x.n]), who.jobs.map((x) => [x.key, x.n])], [[['السعودية', 2]], [['مصر', 2]], [['محاسب', 2]]]);

            const lecture = await Lecture.create({ program: prog._id, titleAr: 'محاضرة', startsAt: at(5, 1) });
            for (const [c, score] of [[c1, 3], [c2, 4]]) await LectureRating.collection.insertOne({ lecture: lecture._id, program: prog._id, customer: c._id, score, createdAt: at(6, 1), updatedAt: at(6, 1) });
            await QuizAttempt.collection.insertOne({ module: new ObjectId(), program: prog._id, customer: c1._id, percent: 70, createdAt: at(6, 1) });
            const q = await deeper.quality(old.from, old.to);
            assert.deepEqual([q.average, q.lowest.length, q.quizzes.map((x) => [x.avg, x.people])], [{ avg: 3.5, n: 2 }, 1, [[70, 1]]]);

            const [dip, mas] = [await course({ type: 'diploma' }), await course({ type: 'master' })];
            const en = (c, program, status) => Enrollment.collection.insertOne({ enrollmentNo: `EN-${n}-${++no}`, customer: c._id, program: program._id, programTitleAr: program.titleAr, status, completedAt: new Date(), enrolledAt: new Date(), modules: [], updatedAt: new Date() });
            await en(c1, prog, 'completed'); await en(c1, dip, 'completed'); await en(c2, prog, 'completed'); await en(c2, dip, 'active');
            const f = await deeper.finishers();
            assert.deepEqual(f.items.map((x) => [String(x.id), String(x.next.id)]), [[String(c1._id), String(mas._id)]]);
            assert.deepEqual((await o('GET', '/api/v2/customers?list=finished')).data.items.map((x) => String(x.id || x._id)), [String(c1._id)]);
        });

        await t.test('the dashboard: all of it for the owner, and refused to others', async () => {
            const d = (await o('GET', '/api/v2/insights?from=2020-01-01&to=2020-06-30')).data;
            assert.ok(d.money.coming.months.length === 6 && d.sales.replies.sent >= 3 && d.learning.quality.average && d.learning.finished.total === 1 && d.staff.targets && d.attention.receipts === 0);
            assert.equal((await o('GET', `/api/v2/insights?from=2020-01-01&to=2020-06-30&program=${prog._id}`)).data.learning.finished.total, 1);
            assert.equal((await o('GET', `/api/v2/insights?from=2020-01-01&to=2020-06-30&employee=${emp2._id}`)).data.learning.finished.total, 0);
            assert.equal((await e('GET', '/api/v2/insights')).status, 403);
        });
    } finally {
        server.close();
        await mongoose.disconnect();
    }
});
