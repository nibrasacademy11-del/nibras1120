const test = require('node:test');
const assert = require('node:assert/strict');
const settledCharge = require('../support/settledCharge');

// The fixes of the system review of 23 Dec 2026, each tried the way it used to go wrong.
// Needs a throwaway database: TEST_MONGO_URI=... node --test test/integration
const TEST_URI = process.env.TEST_MONGO_URI;
const skip = TEST_URI ? false : 'TEST_MONGO_URI is not set';

test('review fixes', { skip }, async (t) => {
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
    const M = (n) => require(`../../models/${n}`);
    const [User, Customer, Course, Enrollment, Certificate, Employee, Team, Notification, CohortMember, ReminderLog] = ['User', 'Customer', 'Course', 'Enrollment', 'Certificate', 'Employee', 'Team', 'Notification', 'CohortMember', 'ReminderLog'].map(M);
    const F = M('finance');
    const { CommissionLine } = M('commission');
    const mail = require('../../lib/mail');
    const hub = require('../../modules/finance/hubController');
    const reminders = require('../../modules/finance/reminderJobs');
    await require('../../config/db')();
    await M('RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 8);
    const mk = (role, n = '') => User.create({ name: `${role}${n} ${tag}`, email: `rf-${role}${n}-${tag}@test.local`, password: hash, role });
    const [owner, emp, gone, learner] = [await mk('super_admin'), await mk('employee'), await mk('employee', '2'), await mk('customer')];
    const team = await Team.create({ nameAr: `فريق ${tag}` });
    const e1 = await Employee.create({ user: emp._id, employeeNo: `RF-${tag}-1`, nameAr: 'موظف', team: team._id });
    const e2 = await Employee.create({ user: gone._id, employeeNo: `RF-${tag}-2`, nameAr: 'ماشي', team: team._id });
    const client = (ip) => {
        const jar = {};
        return async (method, url, body) => {
            const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(ip ? { 'X-Forwarded-For': ip } : {}), Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') }, body: body ? JSON.stringify(body) : undefined });
            for (const c of res.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); jar[k] = v; }
            let data = null;
            try { data = await res.json(); } catch { data = null; }
            return { status: res.status, data };
        };
    };
    const login = async (u) => { const c = client(); assert.equal((await c('POST', '/api/auth/login', { email: u.email, password: pw })).status, 200); return c; };
    let n = 0;
    const customer = (own, user) => { n += 1; const phone = `010${String(Date.now()).slice(-6)}${String(n).padStart(2, '0')}`; return Customer.create({ customerNo: `NB-RF${tag}${n}`, internalId: `rf-${tag}-${n}`, nameAr: `عميل ${n}`, status: 'lead', owner: own || null, team: own ? team._id : null, user: user || null, contact: { email: `rf-c${n}-${tag}@test.local`, phone, phoneNorm: require('../../lib/customerData').normalizePhone(phone) } }); };
    const cairoDay = (shift = 0) => require('../../lib/backup').dayIn('Africa/Cairo', new Date(Date.now() + shift * 864e5));
    const noon = (shift = 0) => new Date(`${cairoDay(shift)}T10:00:00Z`);

    try {
        const o = await login(owner);
        const e = await login(emp);
        const month = new Date().toISOString().slice(0, 7);
        const account = (await o('POST', '/api/v2/finance/accounts', { code: `RF-${tag}`, nameAr: 'خزينة', type: 'cash', currency: 'EGP', allowEmployees: true })).data.item;
        const program = await Course.create({ titleAr: `دبلوم ${tag}`, titleEn: 'D', slug: `rf-${tag}`, type: 'diploma', specialty: 'test', price: 0 });
        await o('POST', `/api/v2/programs/${program._id}/modules`, { titleAr: 'محور', hours: 5 });
        const group = (await o('POST', `/api/v2/programs/${program._id}/cohorts`, { nameAr: `جروب ${tag}`, status: 'open' })).data.item;
        const enroll = async (c) => (await o('POST', '/api/v2/enrollments', { customer: String(c._id), program: String(program._id), cohort: group._id })).data.item;
        const charge = async (c, amount, extra = {}) => (await o('POST', '/api/v2/charges', { customer: String(c._id), description: 'رسوم', currency: 'EGP', listAmount: amount, ...extra })).data.item;
        const pay = (who, c, ch, amount) => who('POST', '/api/v2/payments', { customer: String(c._id), charge: ch._id, account: account._id, amount, method: 'cash' });

        await t.test('a commission is paid once: with the salary or from payouts; a late one waits for the next sheet', async () => {
            const line = (amount, status, period = month) => CommissionLine.create({ beneficiary: emp._id, team: team._id, role: 'adjustment', kind: 'adjustment', commissionable: 0, amount, currency: 'EGP', date: new Date(), period, status, approvedAt: status === 'approved' ? new Date() : null, note: 't', createdBy: owner._id });
            await o('PUT', `/api/v2/payroll/salaries/${e1._id}`, { basic: 5000, currency: 'EGP' });
            await o('PUT', `/api/v2/payroll/salaries/${e2._id}`, { basic: 4000, currency: 'EGP' });
            await customer(gone._id);
            const none = await o('POST', `/api/v2/employees/${e2._id}/offboard`, { reason: 'استقال' });
            assert.equal(none.data.code, 'TRANSFER_REQUIRED', 'nobody leaves with customers in their name');
            assert.equal((await o('GET', `/api/v2/employees/${e2._id}`)).data.open.customers, 1);
            assert.equal((await o('POST', `/api/v2/employees/${e2._id}/offboard`, { reason: 'استقال', transferTo: String(emp._id) })).status, 200);
            const early = await line(150, 'approved', '2020-01');
            await line(700, 'approved');
            const late = await line(300, 'due');
            let run = (await o('POST', '/api/v2/payroll/runs', { month })).data.item;
            const mine = (r) => r.lines.find((l) => String(l.user) === String(emp._id));
            assert.ok(run.lines.some((l) => String(l.user) === String(gone._id)), 'who left this month is still in its sheet');
            assert.equal(mine(run).commission, 850, 'with the one approved after its own month');
            const neg = await o('PUT', `/api/v2/payroll/runs/${run._id}/lines/${emp._id}`, { deduction: 9000, deductionNote: 'x', __v: run.__v });
            assert.equal(neg.data.code, 'NEGATIVE_NET');
            run = (await o('GET', `/api/v2/payroll/runs/${run._id}`)).data.item;
            const ok = await o('POST', `/api/v2/payroll/runs/${run._id}/approve`, { __v: run.__v });
            assert.equal(ok.status, 200, JSON.stringify(ok.data));
            assert.equal((await CommissionLine.findById(early._id)).status, 'paid');
            assert.equal((await o('POST', '/api/v2/commissions/payouts', { beneficiary: String(emp._id), account: account._id, allowNegative: true })).status, 400, 'nothing left to pay');
            await o('POST', '/api/v2/commissions/approve', { ids: [String(late._id)] });
            const [y, m] = month.split('-').map(Number);
            const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
            const sheet = (await o('POST', '/api/v2/payroll/runs', { month: next })).data.item;
            assert.equal(sheet && mine(sheet).commission, 300, 'the late one is in the next sheet');
            await o('DELETE', `/api/v2/payroll/runs/${sheet._id}`);
        });

        await t.test('no certificate by itself when no amount was ever recorded; the employee is told', async () => {
            await Notification.init();   // "told once" rests on a unique index, still building on a fresh database
            const auto = require('../../modules/learning/autoCertificates');
            const c = await customer(emp._id);
            const x = await enroll(c);
            await Enrollment.updateOne({ _id: x._id }, { $set: { 'modules.0.status': 'approved' } });
            await auto.afterProgress([x._id]);
            await auto.afterProgress([x._id]);
            assert.equal(await Certificate.countDocuments({ customer: c._id }), 0);
            assert.equal(await Notification.countDocuments({ user: emp._id, type: 'certificate_no_charge', link: `/customers/${c._id}` }), 1, 'told once');
            const listed = (await o('GET', '/api/v2/certificates/eligible')).data.items.find((i) => i.enrollment === x._id);
            assert.equal(listed.noCharge, true);
            await settledCharge(c._id, x._id);
            await auto.afterPayment(c._id);
            assert.equal(await Certificate.countDocuments({ customer: c._id, kind: 'module' }), 1, 'issued once the amount is recorded and settled');
        });

        await t.test('a discount never takes the amount under what was paid', async () => {
            const c = await customer(emp._id);
            const ch = await charge(c, 1000);
            const asked = await e('POST', `/api/v2/charges/${ch._id}/discount`, { amount: 500, reason: 'خصم' });
            assert.equal(asked.status, 201, JSON.stringify(asked.data));
            assert.equal((await pay(o, c, ch, 900)).status, 201);
            const a = await F.Approval.findOne({ type: 'discount', status: 'pending', customer: c._id });
            assert.equal((await o('POST', `/api/v2/approvals/${a._id}/decide`, { decision: 'approve', __v: a.__v })).data.code, 'BELOW_PAID');
            assert.equal((await F.Charge.findById(ch._id)).netAmount, 1000);
            assert.equal((await o('POST', `/api/v2/approvals/${a._id}/decide`, { decision: 'reject', note: 'دفع أكتر', __v: a.__v })).status, 200);
        });

        await t.test('an installment is late from the day after; reminders keep working hours, retry, and skip who paid', async () => {
            const c = await customer(emp._id);
            const ch = await charge(c, 600, { installments: { count: 2, firstDue: cairoDay(), everyMonths: 1 } });
            const rows = await hub._unpaidRows({ customer: c._id }, noon());
            assert.equal(rows[0].late, false, 'not late on its own day');
            assert.equal((await hub._unpaidRows({ customer: c._id }, noon(1)))[0].late, true);
            assert.equal((await reminders.run(new Date(`${cairoDay()}T00:30:00Z`))).outsideHours, true, 'nothing at night');
            const emails = require('../../lib/customerEmails');
            const real = emails.installment;
            const to = [];
            let works = false;
            emails.installment = async (address) => { to.push(address); return works ? { sent: true } : { sent: false, reason: 'failed' }; };
            const mine = () => to.filter((x) => x === c.contact.email).length;
            try {
                await reminders.run(noon());
                assert.equal(mine(), 1);
                works = true;
                await reminders.run(new Date(+noon() + 36e5));
                assert.equal(mine(), 2, 'the failed one is tried again');
                await reminders.run(new Date(+noon() + 2 * 36e5));
                assert.equal(mine(), 2, 'and once sent, never again');
                assert.equal((await ReminderLog.findOne({ customer: c._id, channel: 'email' })).failed, false);
                // paid, waiting for finance: tomorrow's "late" reminder does not go
                const c2 = await customer(emp._id);
                const ch2 = await charge(c2, 300, { installments: { count: 1, firstDue: cairoDay(), everyMonths: 1 } });
                assert.equal((await pay(e, c2, ch2, 300)).data.item.status, 'pending');
                const c3 = await customer(emp._id);
                await charge(c3, 300, { installments: { count: 1, firstDue: cairoDay(), everyMonths: 1 } });
                await Customer.updateOne({ _id: c3._id }, { $set: { archived: true } });
                await reminders.run(noon(1));
                assert.ok(!to.includes(c2.contact.email), 'who paid is not reminded');
                assert.ok(!to.includes(c3.contact.email), 'nor an archived file');
                assert.equal(mine(), 3, 'who did not pay is told it is late');
            } finally {
                emails.installment = real;
            }
            assert.ok(ch);
        });

        await t.test('moving or cancelling a lecture tells its people; a whole-program Zoom lecture moves', async () => {
            const c = await customer(emp._id, learner._id);
            await enroll(c);
            const zoom = require('../../lib/zoom');
            const keep = { ...zoom };
            const topics = [];
            Object.assign(zoom, { isConfigured: () => true, createMeeting: async () => ({ id: 1, join_url: 'https://zoom.us/j/1', password: '1' }), updateMeeting: async (id, p) => { topics.push(p.topic); }, deleteMeeting: async () => {} });
            const mod = String((await M('ProgramModule').findOne({ program: program._id }))._id);
            try {
                const l = (await o('POST', `/api/v2/programs/${program._id}/lectures`, { module: mod, titleAr: 'محاضرة عامة', startsAt: new Date(Date.now() + 864e5).toISOString(), mode: 'zoom' })).data.item;
                const before = mail.outbox.length;
                const up = await o('PUT', `/api/v2/lectures/${l._id}`, { startsAt: new Date(Date.now() + 2 * 864e5).toISOString(), __v: l.__v });
                assert.equal(up.status, 200, JSON.stringify(up.data));
                assert.match(topics[0], new RegExp(tag), 'the meeting carries the program name');
                assert.equal(await Notification.countDocuments({ user: learner._id, type: 'lecture_moved' }), 1);
                assert.ok(mail.outbox.slice(before).some((m) => m.kind === 'lecture-moved' || /ميعاد جديد/.test(m.subject)), 'by email too');
                assert.equal((await o('PUT', `/api/v2/lectures/${l._id}`, { titleAr: 'اسم تاني', __v: up.data.item.__v })).status, 200);
                assert.equal(await Notification.countDocuments({ user: learner._id, type: 'lecture_moved' }), 1, 'a new title alone tells nobody');
                assert.equal((await o('POST', `/api/v2/lectures/${l._id}/cancel`, { reason: 'ظرف' })).status, 200);
                assert.equal(await Notification.countDocuments({ user: learner._id, type: 'lecture_cancelled' }), 1);
            } finally {
                Object.assign(zoom, keep);
            }
        });

        await t.test('withdrawing frees the place and settles what happens to the rest', async () => {
            const c = await customer(emp._id);
            const x = await enroll(c);
            const ch = await charge(c, 1000, { enrollment: x._id, installments: { count: 4, firstDue: cairoDay(), everyMonths: 1 } });
            await pay(o, c, ch, 250);
            const put = async (who, body) => who('PUT', `/api/v2/enrollments/${x._id}`, { ...body, __v: (await Enrollment.findById(x._id)).__v });
            assert.equal((await put(o, { status: 'withdrawn', reason: 'انسحب' })).data.code, 'REMAINING_CHOICE');
            assert.equal((await Enrollment.findById(x._id)).status, 'active', 'nothing changed yet');
            assert.equal((await put(e, { status: 'withdrawn', reason: 'انسحب', remaining: 'drop' })).status, 403, 'an employee cannot drop money owed');
            const r = await put(o, { status: 'withdrawn', reason: 'انسحب', remaining: 'drop' });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            assert.equal(await CohortMember.countDocuments({ customer: c._id, status: 'active' }), 0);
            const after = await F.Charge.findById(ch._id);
            assert.deepEqual([after.netAmount, after.status, after.discount.amount], [250, 'active', 750], 'what was paid stays');
            assert.equal((await hub._unpaidRows({ customer: c._id })).length, 0);
            assert.equal((await put(o, { status: 'active', reason: 'رجع' })).status, 200);
            assert.equal(await CohortMember.countDocuments({ customer: c._id, status: 'active' }), 1, 'back in the group');

            const c2 = await customer(emp._id);
            const x2 = await enroll(c2);
            const ch2 = await charge(c2, 400, { enrollment: x2._id });
            const w = await o('PUT', `/api/v2/enrollments/${x2._id}`, { status: 'cancelled', reason: 'غلط', remaining: 'drop', __v: (await Enrollment.findById(x2._id)).__v });
            assert.equal(w.status, 200, JSON.stringify(w.data));
            assert.equal((await F.Charge.findById(ch2._id)).status, 'cancelled', 'nothing was paid: the charge is cancelled');
        });

        await t.test('a website message reaches the employee of the customer', async () => {
            const c = await customer(emp._id);
            const before = await Notification.countDocuments({ user: emp._id, type: 'website_message' });
            assert.ok((await client()('POST', '/api/inquiries', { name: 'عميل', phone: c.contact.phone, email: c.contact.email, message: 'عايز أشترك' })).status < 300);
            for (let i = 0; i < 20 && await Notification.countDocuments({ user: emp._id, type: 'website_message' }) === before; i++) await new Promise((r) => setTimeout(r, 100));
            assert.equal(await Notification.countDocuments({ user: emp._id, type: 'website_message' }), before + 1);
        });

        await t.test('wrong passwords from one address do not lock the owner out elsewhere', async () => {
            const bad = client('203.0.113.7');
            for (let i = 0; i < 10; i++) await bad('POST', '/api/auth/login', { email: owner.email, password: `wrong-${i}` });
            assert.equal((await bad('POST', '/api/auth/login', { email: owner.email, password: pw })).data.code, 'LOCKED', 'that address waits');
            assert.equal((await client('198.51.100.9')('POST', '/api/auth/login', { email: owner.email, password: pw })).status, 200, 'the owner signs in');
        });

        await t.test('the corrected receipt is emailed when asked for', async () => {
            const c = await customer(emp._id);
            const ch = await charge(c, 500);
            const p = (await pay(o, c, ch, 200)).data.item;
            const now = await F.Payment.findById(p._id);
            assert.equal((await o('PUT', `/api/v2/payments/${p._id}`, { __v: now.__v, amount: 220 })).status, 200);
            assert.equal((await e('POST', `/api/v2/payments/${p._id}/email-receipt`, {})).status, 403);
            const before = mail.outbox.length;
            const r = await o('POST', `/api/v2/payments/${p._id}/email-receipt`, {});
            assert.equal(r.status, 200, JSON.stringify(r.data));
            assert.match(JSON.stringify(mail.outbox.slice(before)), /220/);
        });

        await t.test('money given back is taken off the net', async () => {
            const net = async () => (await o('GET', '/api/v2/insights?period=month')).data?.money?.net?.find((x) => x.currency === 'EGP')?.amount;
            const c = await customer(emp._id);
            const ch = await charge(c, 500);
            const p = (await pay(o, c, ch, 500)).data.item;
            const before = await net();
            assert.equal(typeof before, 'number');
            await o('POST', `/api/v2/payments/${p._id}/refunds`, { amount: 120, reason: 'رجوع' });
            const a = await F.Approval.findOne({ type: 'refund', status: 'pending', customer: c._id });
            if (a) await o('POST', `/api/v2/approvals/${a._id}/decide`, { decision: 'approve', __v: a.__v });
            assert.equal(await net(), before - 120);
        });
    } finally {
        await User.updateMany({ email: new RegExp(`rf-.*-${tag}@test.local`) }, { status: 'disabled' });
        server.close();
        await mongoose.disconnect();
    }
});
