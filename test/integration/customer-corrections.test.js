// (23 Dec 2026) The owner and the general manager correct everything in a customer's file: charges,
// discounts, installments, payments (with the account balance and commissions following), notes and
// logged contacts. Nobody else can. The first payment is typed freely, without an approval.
// Runs only with TEST_MONGO_URI pointing at a TEST database.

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

test('corrections in the customer file', { skip }, async (t) => {
    process.env.MONGO_URI = TEST_URI;
    process.env.JWT_SECRET = 'integration-' + Math.random();
    process.env.EMAIL_USER = '';
    process.env.EMAIL_PASS = '';
    process.env.ADMIN_EMAIL = '';
    process.env.ADMIN_PASSWORD = '';
    const mongoose = require('mongoose');
    const bcrypt = require('bcryptjs');
    const app = require('../../server.js');
    const User = require('../../models/User');
    const Team = require('../../models/Team');
    const Employee = require('../../models/Employee');
    const AuditLog = require('../../models/AuditLog');
    const F = require('../../models/finance');
    const { CommissionLine } = require('../../models/commission');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const mk = (role, n = '') => User.create({ name: `${role}${n} ${tag}`, email: `cc-${role}${n}-${tag}@test.local`, password: hash, role });
    const [gm, leader, emp, emp2, cs] = [await mk('assistant'), await mk('team_leader'), await mk('employee'), await mk('employee', '2'), await mk('customer_service')];
    const team = await Team.create({ nameAr: `فريق ${tag}`, leader: leader._id });
    for (const [i, u] of [emp, leader, emp2].entries()) await Employee.create({ user: u._id, employeeNo: `CC-${tag}-${i}`, nameAr: u.name, team: team._id });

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
    const login = async (u) => {
        const c = client();
        assert.equal((await c('POST', '/api/auth/login', { email: u.email, password: pw })).status, 200);
        return c;
    };

    try {
        const g = await login(gm);
        const e = await login(emp);
        const tl = await login(leader);
        const s = await login(cs);
        const from = new Date(Date.now() - 90 * 864e5).toISOString();
        await g('POST', '/api/v2/commissions/rates', { user: emp._id, kind: 'employee', rate: 10, effectiveFrom: from, reason: 'contract' });
        await g('POST', '/api/v2/commissions/rates', { user: emp2._id, kind: 'employee', rate: 20, effectiveFrom: from, reason: 'contract' });
        const mkAcct = async (n, currency) => (await g('POST', '/api/v2/finance/accounts', { code: `${n}-${tag}`, nameAr: `خزينة ${n}`, type: 'cash', currency, allowEmployees: true })).data.item;
        const [a1, a2, usd] = [await mkAcct('A1', 'SAR'), await mkAcct('A2', 'SAR'), await mkAcct('U1', 'USD')];
        const balance = async (a) => (await g('GET', '/api/v2/finance/accounts')).data.items.find((x) => x._id === a._id).balance;
        const customer = (await e('POST', '/api/v2/customers', { nameAr: 'عميل تصحيح', contact: { phone: `0106${String(Date.now()).slice(-7)}` } })).data.item;
        const file = async () => (await g('GET', `/api/v2/customers/${customer.id}/finance`)).data;
        const chargeNow = async (id) => (await file()).charges.find((c) => c._id === id);
        const payNow = async (id) => (await file()).payments.find((p) => p._id === id);
        const net = async (user, receiptNo) => (await CommissionLine.find({ beneficiary: user._id, receiptNo, status: { $ne: 'cancelled' } }).lean()).reduce((a, l) => a + l.amount, 0);
        let charge;
        let pay;

        await t.test('an employee types the first payment, with no approval', async () => {
            const r = await e('POST', '/api/v2/charges', { customer: customer.id, description: 'رسوم', currency: 'SAR', listAmount: 3000, installments: { count: 3, firstAmount: 500, firstDue: new Date().toISOString() } });
            assert.equal(r.status, 201, JSON.stringify(r.data));
            charge = r.data.item;
            assert.deepEqual(charge.installments.map((i) => i.amount), [500, 1250, 1250]);
            assert.equal((await e('POST', '/api/v2/charges', { customer: customer.id, description: 'x', currency: 'SAR', listAmount: 100, installments: { count: 2, firstAmount: 200 } })).data.code, 'FIRST_TOO_BIG');
            const before = (await file()).charges.length;
            assert.equal((await e('POST', '/api/v2/charges', { customer: customer.id, description: 'x', currency: 'SAR', listAmount: 100, discount: 100, discountReason: 'x' })).status, 400);
            assert.equal((await file()).charges.length, before, 'a refused discount leaves no charge behind');
            const p = await e('POST', '/api/v2/payments', { customer: customer.id, account: a1._id, method: 'cash', amount: 1000, charge: charge._id, installmentNo: 1 });
            pay = p.data.item;
            assert.equal(pay.installmentNo, 1);
            assert.equal((await e('POST', '/api/v2/payments', { customer: customer.id, account: a1._id, method: 'cash', amount: 10, installmentNo: 99 })).data.code, 'BAD_NUMBER');
            const none = await e('POST', '/api/v2/payments', { customer: customer.id, account: a1._id, method: 'cash', amount: 10 });
            assert.equal(none.data.item.installmentNo, null, 'the number is optional');
            assert.equal((await g('POST', `/api/v2/payments/${none.data.item._id}/confirm`, { __v: 0, decision: 'reject', reason: 'test' })).status, 200);
        });

        await t.test('payments are corrected by the owner and the general manager only', async () => {
            for (const who of [e, tl, s]) {
                assert.equal((await who('PUT', `/api/v2/payments/${pay._id}`, { __v: pay.__v, amount: 1 })).status, 403);
            }
            assert.equal((await payNow(pay._id)).amount, 1000);
        });

        await t.test('charges are edited by everyone who works on the customer, at once, and by nobody else', async () => {
            const other = await login(emp2);
            for (const who of [e, tl, s]) {
                const made = await who('POST', '/api/v2/charges', { customer: customer.id, description: 'كتب', currency: 'SAR', listAmount: 1000, discount: 100, discountReason: 'x', now: true });
                assert.equal(made.status, 201, JSON.stringify(made.data));
                const id = made.data.item._id;
                assert.deepEqual([made.data.item.netAmount, made.data.item.discount.status], [900, 'approved'], 'the discount applies without waiting');
                const r = await who('PUT', `/api/v2/charges/${id}`, { __v: made.data.item.__v, listAmount: 800, discount: 200, discountReason: 'اتفاق', installments: [{ dueDate: '2027-01-05', amount: 400 }, { dueDate: '2027-02-05', amount: 200 }] });
                assert.equal(r.status, 200, JSON.stringify(r.data));
                assert.deepEqual([r.data.item.netAmount, r.data.item.installments.length], [600, 2]);
                assert.equal((await who('POST', `/api/v2/charges/${id}/discount`, { amount: 300, reason: 'أكتر', now: true })).status, 201);
                assert.equal((await chargeNow(id)).netAmount, 500);
                assert.ok(await AuditLog.exists({ action: 'charge.corrected', resourceId: String(id) }), 'the change is kept in the audit log');
                // a colleague the customer is not with
                assert.equal((await other('PUT', `/api/v2/charges/${id}`, { __v: 0, listAmount: 1 })).status, 404);
                assert.equal((await other('POST', `/api/v2/charges/${id}/discount`, { amount: 1, reason: 'x', now: true })).status, 404);
                assert.equal((await who('POST', `/api/v2/charges/${id}/cancel`, { reason: 'x' })).status, 403, 'cancelling stays with the owner and the general manager');
                assert.equal((await g('POST', `/api/v2/charges/${id}/cancel`, { reason: 'غلط' })).status, 200);
                assert.equal((await chargeNow(id)).status, 'cancelled');
            }
            // what is paid still guards the charge
            assert.equal((await g('POST', `/api/v2/charges/${charge._id}/cancel`, { reason: 'x' })).data.code, 'HAS_PAYMENTS');
            assert.equal(await F.Approval.countDocuments({ customer: customer.id, type: 'discount', status: 'pending' }), 0);
        });

        await t.test('a payment still waiting is corrected without touching the account', async () => {
            const r = await g('PUT', `/api/v2/payments/${pay._id}`, { __v: pay.__v, amount: 900, note: 'صححها المدير' });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            assert.equal(await balance(a1), 0);
            const ok = await g('POST', `/api/v2/payments/${pay._id}/confirm`, { __v: r.data.item.__v });
            assert.equal(ok.status, 200, JSON.stringify(ok.data));
            assert.equal(await balance(a1), 900);
            assert.equal(await net(emp, pay.receiptNo), 90);
        });

        await t.test('amount: balance, remaining and commission follow', async () => {
            const cur = await payNow(pay._id);
            assert.equal((await g('PUT', `/api/v2/payments/${pay._id}`, { __v: cur.__v + 5, amount: 1200 })).data.code, 'EDIT_CONFLICT');
            const r = await g('PUT', `/api/v2/payments/${pay._id}`, { __v: cur.__v, amount: 1200, reason: 'اتكتب غلط' });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            assert.equal(await balance(a1), 1200);
            assert.equal((await chargeNow(charge._id)).balance.remaining, 1800);
            assert.equal(await net(emp, pay.receiptNo), 120);
            const log = await AuditLog.findOne({ action: 'payment.corrected', resourceId: String(pay._id) }).sort({ at: -1, _id: -1 }).lean();
            assert.deepEqual({ ...log.changes.amount }, { from: 900, to: 1200 });
            assert.equal(log.reason, 'اتكتب غلط');
        });

        await t.test('account, date, method, number and note', async () => {
            const cur = await payNow(pay._id);
            const at = new Date(Date.now() - 2 * 864e5).toISOString();
            const r = await g('PUT', `/api/v2/payments/${pay._id}`, { __v: cur.__v, account: a2._id, paidAt: at, method: 'bank_transfer', reference: 'TR-1', installmentNo: 2, note: '' });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            assert.equal(await balance(a1), 0);
            assert.equal(await balance(a2), 1200);
            assert.equal(r.data.item.paidAt, at);
            assert.equal(r.data.item.installmentNo, 2);
            assert.equal((await CommissionLine.findOne({ payment: pay._id, beneficiary: emp._id }).lean()).date.toISOString(), at);
            assert.equal((await g('PUT', `/api/v2/payments/${pay._id}`, { __v: r.data.item.__v, paidAt: new Date(Date.now() + 3 * 864e5).toISOString() })).status, 400, 'never in the future');
        });

        await t.test('another currency needs what it covers, and moves the commission to it', async () => {
            let cur = await payNow(pay._id);
            assert.equal((await g('PUT', `/api/v2/payments/${pay._id}`, { __v: cur.__v, account: usd._id, amount: 300 })).data.code, 'CHARGE_AMOUNT_REQUIRED');
            assert.equal(await balance(a2), 1200, 'a refused correction changes nothing');
            let r = await g('PUT', `/api/v2/payments/${pay._id}`, { __v: cur.__v, account: usd._id, amount: 300, chargeAmount: 1125 });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            assert.equal(await balance(usd), 300);
            assert.equal((await chargeNow(charge._id)).balance.paid, 1125);
            const line = await CommissionLine.findOne({ payment: pay._id, beneficiary: emp._id }).lean();
            assert.deepEqual([line.currency, line.amount], ['USD', 30]);
            r = await g('PUT', `/api/v2/payments/${pay._id}`, { __v: r.data.item.__v, note: 'بس ملاحظة' });
            assert.equal(r.data.item.chargeAmount, 1125, 'a note alone keeps what the payment covers');
            r = await g('PUT', `/api/v2/payments/${pay._id}`, { __v: r.data.item.__v, account: a1._id, amount: 1000 });
            assert.equal(r.status, 200);
            assert.equal(await balance(usd), 0);
            assert.equal((await chargeNow(charge._id)).balance.paid, 1000);
        });

        await t.test('another collector, and back again', async () => {
            let r = await g('PUT', `/api/v2/payments/${pay._id}`, { __v: (await payNow(pay._id)).__v, collectedBy: emp2._id });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            assert.deepEqual([await net(emp, pay.receiptNo), await net(emp2, pay.receiptNo)], [0, 200]);
            r = await g('PUT', `/api/v2/payments/${pay._id}`, { __v: r.data.item.__v, collectedBy: emp._id });
            assert.deepEqual([await net(emp, pay.receiptNo), await net(emp2, pay.receiptNo)], [100, 0]);
        });

        await t.test('a commission already paid is never changed: the difference is a new line', async () => {
            const line = await CommissionLine.findOne({ payment: pay._id, beneficiary: emp._id, kind: 'earned' }).lean();
            assert.equal((await g('POST', '/api/v2/commissions/approve', { period: line.period, beneficiary: emp._id })).status, 200);
            assert.equal((await g('POST', '/api/v2/commissions/payouts', { beneficiary: emp._id, account: a1._id })).status, 201);
            const after = await balance(a1);
            let r = await g('PUT', `/api/v2/payments/${pay._id}`, { __v: (await payNow(pay._id)).__v, amount: 1500 });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            assert.equal(await balance(a1), after + 500);
            const paid = await CommissionLine.findById(line._id).lean();
            assert.deepEqual([paid.status, paid.amount], ['paid', 100]);
            assert.equal(await net(emp, pay.receiptNo), 150);
            // corrected again and again, the total still follows the payment
            r = await g('PUT', `/api/v2/payments/${pay._id}`, { __v: r.data.item.__v, amount: 800 });
            assert.equal(await net(emp, pay.receiptNo), 80);
            r = await g('PUT', `/api/v2/payments/${pay._id}`, { __v: r.data.item.__v, collectedBy: emp2._id });
            assert.deepEqual([await net(emp, pay.receiptNo), await net(emp2, pay.receiptNo)], [0, 160]);
            r = await g('PUT', `/api/v2/payments/${pay._id}`, { __v: r.data.item.__v, amount: 900 });
            assert.deepEqual([await net(emp, pay.receiptNo), await net(emp2, pay.receiptNo)], [0, 180], 'whoever lost the payment does not get it back with a new amount');
            r = await g('PUT', `/api/v2/payments/${pay._id}`, { __v: r.data.item.__v, collectedBy: emp._id, amount: 1000 });
            assert.deepEqual([await net(emp, pay.receiptNo), await net(emp2, pay.receiptNo)], [100, 0]);
        });

        await t.test('a closed month is not touched', async () => {
            const last = new Date();
            last.setUTCMonth(last.getUTCMonth() - 1, 15);
            const key = last.toISOString().slice(0, 7);
            await g('POST', `/api/v2/finance/periods/${key}`, { status: 'closed', reason: 'month end' });
            assert.equal((await g('PUT', `/api/v2/payments/${pay._id}`, { __v: (await payNow(pay._id)).__v, paidAt: last.toISOString() })).data.code, 'PERIOD_CLOSED');
            await g('POST', `/api/v2/finance/periods/${key}`, { status: 'open', reason: 'test cleanup' });
        });

        await t.test('after a refund the amount cannot go under it, nor the account change', async () => {
            const r = await g('POST', `/api/v2/payments/${pay._id}/refunds`, { amount: 200, reason: 'x' });
            assert.equal((await g('PUT', `/api/v2/payments/${pay._id}`, { __v: (await payNow(pay._id)).__v, amount: 700 })).data.code, 'REQUEST_PENDING');
            await g('POST', `/api/v2/approvals/${r.data.approval._id}/decide`, { decision: 'approve', __v: r.data.approval.__v });
            const cur = await payNow(pay._id);
            assert.equal((await g('PUT', `/api/v2/payments/${pay._id}`, { __v: cur.__v, amount: 150 })).data.code, 'BELOW_REFUNDED');
            assert.equal((await g('PUT', `/api/v2/payments/${pay._id}`, { __v: cur.__v, account: a2._id })).data.code, 'HAS_REFUNDS');
            assert.equal((await g('PUT', `/api/v2/payments/${pay._id}`, { __v: cur.__v, amount: 1100 })).status, 200);
            assert.equal((await chargeNow(charge._id)).balance.paid, 900);
            assert.equal(await net(emp, pay.receiptNo), 90, '10% of the 900 kept');
        });

        await t.test('the charge: text, amount, discount and every installment', async () => {
            let cur = await chargeNow(charge._id);
            const put = async (body) => g('PUT', `/api/v2/charges/${charge._id}`, { __v: (await chargeNow(charge._id)).__v, ...body });
            assert.equal((await put({ installments: [{ dueDate: '2027-01-01', amount: 100 }] })).data.code, 'INSTALLMENTS_SUM');
            assert.equal((await put({ listAmount: 500 })).data.code, 'BELOW_PAID');
            assert.equal((await put({ currency: 'USD' })).data.code, 'HAS_PAYMENTS');
            assert.equal((await put({ discount: 5000 })).status, 400);
            assert.equal((await chargeNow(charge._id)).netAmount, cur.netAmount, 'refused changes leave it as it was');
            const r = await put({ description: 'رسوم الماجستير', listAmount: 4000, discount: 1000, discountReason: 'خصم خاص', installments: [{ dueDate: '2027-02-10', amount: 2300 }, { dueDate: '2027-01-05', amount: 700 }] });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            cur = await chargeNow(charge._id);
            assert.deepEqual([cur.description, cur.listAmount, cur.netAmount, cur.discount.status, cur.discount.reason], ['رسوم الماجستير', 4000, 3000, 'approved', 'خصم خاص']);
            assert.deepEqual(cur.installments.map((i) => [i.no, i.dueDate.slice(0, 10), i.amount]), [[1, '2027-01-05', 700], [2, '2027-02-10', 2300]]);
            assert.equal(cur.balance.remaining, 2100);
            // only the amount changes: the first payment stays as typed
            await put({ listAmount: 4500 });
            assert.deepEqual((await chargeNow(charge._id)).installments.map((i) => i.amount), [700, 2800]);
        });

        await t.test('an old discount request still waiting is closed by the edit; a discount sent now applies at once', async () => {
            const c2 = (await e('POST', '/api/v2/charges', { customer: customer.id, description: 'كتب', currency: 'SAR', listAmount: 1000 })).data.item;
            const asked = await e('POST', `/api/v2/charges/${c2._id}/discount`, { amount: 100, reason: 'طلب' });
            assert.equal((await chargeNow(c2._id)).netAmount, 1000);
            let cur = await chargeNow(c2._id);
            assert.equal((await g('PUT', `/api/v2/charges/${c2._id}`, { __v: cur.__v, description: 'كتب ومراجع' })).status, 200);
            assert.equal((await F.Approval.findById(asked.data.approval._id)).status, 'pending', 'other edits leave the request waiting');
            cur = await chargeNow(c2._id);
            assert.equal((await g('PUT', `/api/v2/charges/${c2._id}`, { __v: cur.__v, discount: 150, discountReason: 'اتفاق' })).status, 200);
            assert.equal((await F.Approval.findById(asked.data.approval._id)).status, 'approved');
            assert.equal((await chargeNow(c2._id)).netAmount, 850);
            const c3 = await g('POST', '/api/v2/charges', { customer: customer.id, description: 'رسوم', currency: 'SAR', listAmount: 1000, discount: 200, discountReason: 'x', now: true, installments: { count: 2, firstAmount: 100 } });
            assert.deepEqual([c3.data.item.netAmount, ...c3.data.item.installments.map((i) => i.amount)], [800, 100, 700]);
            assert.equal((await g('POST', `/api/v2/charges/${c3.data.item._id}/cancel`, { reason: 'غلط' })).status, 200);
            assert.equal((await g('PUT', `/api/v2/charges/${c3.data.item._id}`, { __v: 9, listAmount: 5 })).data.code, 'NOT_ACTIVE');
        });

        await t.test('the general manager cancels a payment at once; its paid commission is taken back', async () => {
            const p = (await g('POST', '/api/v2/payments', { customer: customer.id, account: a2._id, method: 'cash', amount: 500, collectedBy: emp._id })).data.item;
            assert.equal(await balance(a2), 500);
            const period = new Date().toISOString().slice(0, 7);
            await g('POST', '/api/v2/commissions/approve', { period, beneficiary: emp._id });
            await g('PUT', `/api/v2/payments/${p._id}`, { __v: p.__v, amount: 600 });
            const v = await g('POST', `/api/v2/payments/${p._id}/void`, { reason: 'مكررة', now: true });
            assert.equal(v.status, 201, JSON.stringify(v.data));
            assert.equal((await payNow(p._id)).status, 'voided');
            assert.equal(await balance(a2), 0);
            assert.equal(await net(emp, p.receiptNo), 0);
            assert.equal((await g('PUT', `/api/v2/payments/${p._id}`, { __v: (await payNow(p._id)).__v, amount: 5 })).data.code, 'NOT_ACTIVE');
            // an employee's request still waits for a decision
            const w = await e('POST', `/api/v2/payments/${pay._id}/void`, { reason: 'x', now: true });
            assert.ok(w.status !== 201 || (await payNow(pay._id)).status === 'confirmed');
        });

        await t.test('notes and logged contacts', async () => {
            const n = (await e('POST', `/api/v2/customers/${customer.id}/notes`, { body: 'ملاحظة فيها غلط' })).data.item;
            assert.equal((await s('PUT', `/api/v2/notes/${n._id}`, { __v: n.__v, body: 'x' })).status, 403);
            const n2 = await g('PUT', `/api/v2/notes/${n._id}`, { __v: n.__v, body: 'ملاحظة مظبوطة' });
            assert.equal(n2.status, 200, JSON.stringify(n2.data));
            const timeline = async () => (await g('GET', `/api/v2/customers/${customer.id}/timeline`)).data.items.map((x) => x.summary).join('\n');
            assert.ok((await timeline()).includes('ملاحظة مظبوطة') && !(await timeline()).includes('فيها غلط'));
            await g('PUT', `/api/v2/notes/${n._id}`, { __v: n2.data.item.__v, archived: true });
            assert.equal((await g('GET', `/api/v2/customers/${customer.id}/notes`)).data.items.length, 0);
            assert.ok(!(await timeline()).includes('ملاحظة مظبوطة'));

            const x = (await e('POST', `/api/v2/customers/${customer.id}/communications`, { channel: 'call', outcome: 'reached', summary: 'مكالمة غلط' })).data.item;
            assert.equal((await e('PUT', `/api/v2/communications/${x._id}`, { summary: 'x' })).status, 403);
            assert.equal((await tl('PUT', `/api/v2/communications/${x._id}`, { summary: 'x' })).status, 403);
            const x2 = await g('PUT', `/api/v2/communications/${x._id}`, { channel: 'whatsapp', summary: 'رسالة واتساب' });
            assert.equal(x2.data.item.channel, 'whatsapp');
            assert.ok((await timeline()).includes('رسالة واتساب') && !(await timeline()).includes('مكالمة غلط'));
            assert.equal((await g('PUT', `/api/v2/communications/${x._id}`, { archived: true })).status, 200);
            assert.equal((await g('GET', `/api/v2/customers/${customer.id}/communications`)).data.items.length, 0);
        });

        await t.test('the account statement adds up to the balance', async () => {
            const st = (await g('GET', `/api/v2/finance/accounts/${a1._id}/statement`)).data;
            const list = st.movements || st.items || st.lines || [];
            assert.ok(list.length, 'has movements');
            const sum = list.reduce((a, m) => a + (m.direction === 'in' ? m.amount : -m.amount), 0);
            assert.equal(Math.round(sum * 100) / 100, await balance(a1));
        });

        // MongoDB asks for a second try when two people save at the same moment
        await t.test('a second try asked for by the database saves the money once', async () => {
            const { MongoServerError } = require('mongodb');
            const create = F.Movement.create;
            let failures = 0;
            F.Movement.create = async function forced(...args) {
                const made = await create.apply(this, args);
                if (failures > 0) {
                    failures -= 1;
                    const err = new MongoServerError({ message: 'WriteConflict (forced by the test)', code: 112 });
                    err.addErrorLabel('TransientTransactionError');
                    throw err;
                }
                return made;
            };
            try {
                const start = await balance(a1);
                const made = (await e('POST', '/api/v2/payments', { customer: customer.id, account: a1._id, method: 'cash', amount: 100 })).data.item;
                failures = 1;
                const ok = await g('POST', `/api/v2/payments/${made._id}/confirm`, { __v: made.__v });
                assert.equal(ok.status, 200, JSON.stringify(ok.data));
                assert.equal((await payNow(made._id)).status, 'confirmed');
                assert.equal(await balance(a1), start + 100, 'entered once');
                failures = 1;
                const fixed = await g('PUT', `/api/v2/payments/${made._id}`, { __v: ok.data.item.__v, amount: 80 });
                assert.equal(fixed.status, 200, JSON.stringify(fixed.data));
                assert.equal(await balance(a1), start + 80);
                failures = 1;
                const gone = await g('POST', `/api/v2/payments/${made._id}/void`, { reason: 'x', now: true });
                assert.equal(gone.status, 201, JSON.stringify(gone.data));
                assert.equal((await payNow(made._id)).status, 'voided');
                assert.equal(await balance(a1), start);
                assert.equal(await F.Approval.countDocuments({ 'target.id': made._id, status: 'pending' }), 0, 'its request is closed too');
                assert.equal(failures, 0);
            } finally {
                F.Movement.create = create;
            }
        });
    } finally {
        await User.updateMany({ email: new RegExp(`cc-.*-${tag}@test.local`) }, { status: 'disabled' });
        server.close();
        await mongoose.disconnect();
    }
});
