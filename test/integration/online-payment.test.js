// (28 Dec 2026) Online payment through Fawaterak, with a stand-in for their site: money is recorded only
// when they say it was paid, once, on the right customer and amount; and a paid order cannot be deleted.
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

test('online payment', { skip }, async (t) => {
    const KEY = 'integration-gateway-key';
    Object.assign(process.env, { MONGO_URI: TEST_URI, JWT_SECRET: `integration-${Math.random()}`, EMAIL_USER: '', EMAIL_PASS: '', ADMIN_EMAIL: '', ADMIN_PASSWORD: '', MAIL_CAPTURE: '1', JOBS: 'off', FAWATERAK_API_KEY: KEY, FAWATERAK_MODE: 'test', SITE_URL: 'https://site.test' });

    // ---- the stand-in for Fawaterak ----
    const gate = { invoices: new Map(), next: 5000, down: false, created: 0, asked: 0 };
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, o = {}) => {
        const u = String(url);
        if (!u.startsWith('https://staging.fawaterk.com/')) return realFetch(url, o);
        const answer = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
        if (gate.down) return new Response('<html>502</html>', { status: 502 });
        assert.equal(o.headers.Authorization, `Bearer ${KEY}`);
        if (u.endsWith('/createInvoiceLink')) {
            const b = JSON.parse(o.body);
            assert.equal(b.cartItems.reduce((s, x) => s + x.price * x.quantity, 0).toFixed(2), b.cartTotal.toFixed(2));
            gate.created += 1;
            const id = String(gate.next += 1);
            gate.invoices.set(id, { invoice_id: Number(id), invoice_key: `key${id}`, currency: b.currency, total: b.cartTotal, total_paid: 0, paid: 0, paid_at: null, payment_method: null, commission: 0, pay_load: JSON.stringify(b.payLoad), sent: b });
            return answer(200, { status: 'success', data: { url: `https://staging.fawaterk.com/lk/${id}`, invoiceKey: `key${id}`, invoiceId: Number(id) } });
        }
        gate.asked += 1;
        const inv = gate.invoices.get(u.split('/').pop());
        return inv ? answer(200, { status: 'success', data: inv }) : answer(422, { status: 'error', message: 'invalid invoice id' });
    };
    const fw = require('../../lib/fawaterak');
    const pay = (id, over = {}) => { const i = gate.invoices.get(String(id)); Object.assign(i, { paid: 1, total_paid: i.total, paid_at: new Date(Date.now() - 1000).toISOString(), payment_method: 'Mastercard-Visa', commission: 12 }, over); return i; };
    const noticeOf = (id, key = KEY) => { const i = gate.invoices.get(String(id)); return { invoice_id: i.invoice_id, invoice_key: i.invoice_key, payment_method: 'Mastercard-Visa', invoice_status: 'paid', pay_load: i.pay_load, hashKey: fw._sign(`InvoiceId=${i.invoice_id}&InvoiceKey=${i.invoice_key}&PaymentMethod=Mastercard-Visa`, key) }; };

    const mongoose = require('mongoose');
    const bcrypt = require('bcryptjs');
    const app = require('../../server.js');
    const m = (x) => require(`../../models/${x}`);
    const [User, Customer, Employee, Enrollment, Course, Inquiry, Notification, OnlinePayment, Cohort] = ['User', 'Customer', 'Employee', 'Enrollment', 'Course', 'Inquiry', 'Notification', 'OnlinePayment', 'Cohort'].map(m);
    const F = require('../../models/finance');
    const online = require('../../modules/pay/onlinePayments');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});
    await Promise.all([F.Payment.init(), OnlinePayment.init()]);

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const n = String(Date.now()).slice(-6);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const mk = (role, i = '') => User.create({ name: `${role}${i} ${tag}`, email: `op-${role}${i}-${tag}@test.local`, password: hash, role, emailVerifiedAt: new Date() });
    const client = async (u) => {
        const jar = {};
        const call = async (method, url, body) => {
            const res = await realFetch(base + url, { method, headers: { 'Content-Type': 'application/json', Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') }, body: body ? JSON.stringify(body) : undefined });
            for (const c of res.headers.getSetCookie()) { const [pair] = c.split(';'); const i = pair.indexOf('='); jar[pair.slice(0, i)] = pair.slice(i + 1); }
            return { status: res.status, data: await res.json().catch(() => null) };
        };
        if (u) assert.equal((await call('POST', '/api/auth/login', { email: u.email, password: pw })).status, 200);
        return call;
    };
    let no = 0;
    const course = (over = {}) => Course.create({ titleAr: `برنامج ${++no}`, titleEn: `Program ${no}`, slug: `op-${tag}-${no}`, type: 'course', specialty: 'إدارة', specialtyKey: 'leadership', price: 1500, currency: 'SAR', status: 'available', ...over });
    const file = (over = {}) => Customer.create({ internalId: `op-${n}-${++no}`, customerNo: `OP-${n}-${no}`, nameAr: `عميل ${no}`, status: 'customer', source: 'website', contact: { phone: `+96655${n}${no}`, phoneNorm: `96655${n}${no}`, email: `c${no}-${tag}@test.local` }, ...over });
    let person = 0;
    const orderOf = async (courses, over = {}) => {
        person += 1;
        return visitor('POST', '/api/inquiries/enrollment', { name: 'سالم أحمد علي', phone: `+9665${String(10000000 + Number(n) * 10 + person).slice(-8)}`, email: `p${person}-${tag}@test.local`, country: 'السعودية', courseIds: courses.map((c) => String(c._id)), paymentMethod: 'online', ...over });
    };
    const opOf = (key) => OnlinePayment.findOne({ key }).lean();
    const moneyIn = async (customer) => (await F.Payment.find({ customer }).lean());

    let visitor;
    try {
        const [owner, gm, emp, buyer, boss] = [await mk('super_admin'), await mk('assistant'), await mk('employee'), await mk('user'), await mk('team_leader')];
        await Employee.create({ user: emp._id, employeeNo: `E-${n}`, nameAr: emp.name, commissionRate: 5 });
        visitor = await client(null);
        const [o, e, b] = [await client(owner), await client(emp), await client(buyer)];

        await t.test('an order opens one invoice at the price on the server, and is paid once whatever arrives together', async () => {
            const prog = await course({ price: 2000, discountPercent: 25 });
            const group = await Cohort.create({ program: prog._id, nameAr: 'مجموعة', status: 'open', startDate: new Date(Date.now() + 864e5) });
            const { status, data } = await orderOf([prog], { price: 1, total: 1 });
            assert.equal(status, 201);
            assert.ok(data.payToken);
            const first = (await visitor('POST', '/api/pay/order', { token: data.payToken })).data;
            assert.match(first.url, /^https:\/\/staging\.fawaterk\.com\/lk\//);
            // pressed twice: the same invoice
            assert.equal((await visitor('POST', '/api/pay/order', { token: data.payToken })).data.url, first.url);
            assert.equal(gate.created, 1);
            const op = await opOf(first.key);
            const inv = gate.invoices.get(op.invoiceId);
            assert.deepEqual([inv.sent.cartTotal, inv.sent.currency, inv.sent.sendEmail, inv.sent.payLoad.ref], [1500, 'SR', false, op.ref]);
            assert.equal(inv.sent.redirectionUrls.webhookUrl, 'https://site.test/api/pay/fawaterak/notice_json');

            // nothing is paid yet, whatever the page or a notice claims
            assert.equal((await visitor('GET', `/api/pay/status/${first.key}`)).data.status, 'open');
            assert.equal((await visitor('POST', '/api/pay/fawaterak/notice_json', noticeOf(op.invoiceId, 'forged'))).status, 403);
            assert.equal((await visitor('POST', '/api/pay/fawaterak/notice_json', noticeOf(op.invoiceId))).status, 200);
            assert.equal(await F.Payment.countDocuments({ reference: new RegExp(`#${op.invoiceId}$`) }), 0);

            pay(op.invoiceId);
            await OnlinePayment.updateOne({ _id: op._id }, { $set: { checkedAt: null } });
            const all = await Promise.all([...Array(4)].map(() => visitor('POST', '/api/pay/fawaterak/notice_json', noticeOf(op.invoiceId))).concat([...Array(3)].map(() => visitor('GET', `/api/pay/status/${first.key}`)), [online.checkOpen()]));
            assert.ok(all.slice(0, 7).every((r) => r.status === 200), JSON.stringify(all.map((r) => r.status)));

            const done = await opOf(first.key);
            assert.deepEqual([done.status, done.attention, done.fee], ['paid', '', 12]);
            const i = await Inquiry.findById(done.inquiry).lean();
            assert.deepEqual([i.paidOnline.amount, i.paidOnline.currency, i.paymentMethod], [1500, 'SAR', 'online']);
            const payments = await moneyIn(done.customer);
            assert.equal(payments.length, 1);
            const p = payments[0];
            assert.deepEqual([p.amount, p.currency, p.method, p.status, p.chargeAmount], [1500, 'SAR', 'gateway', 'confirmed', 1500]);
            const charges = await F.Charge.find({ customer: done.customer }).lean();
            assert.equal(charges.length, 1);
            assert.equal(charges[0].netAmount, 1500);
            const enr = await Enrollment.find({ customer: done.customer }).lean();
            assert.equal(enr.length, 1);
            assert.equal(String(enr[0].cohort), String(group._id));
            assert.equal(String(charges[0].enrollment), String(enr[0]._id));
            assert.equal(await F.Movement.countDocuments({ 'source.id': p._id, direction: 'in', amount: 1500 }), 1);
            assert.equal((await Customer.findById(done.customer)).status, 'customer');
            const account = await F.FinanceAccount.findById(p.account).lean();
            assert.deepEqual([account.type, account.currency], ['gateway', 'SAR']);
            assert.equal(await Notification.countDocuments({ user: owner._id, type: 'online_payment', dedupeKey: `online-paid:${done._id}:${owner._id}` }), 1);

            const page = (await visitor('GET', `/api/pay/status/${first.key}`)).data;
            assert.equal(page.status, 'paid');
            assert.equal(page.receipts[0].no, p.receiptNo);
            assert.ok(!JSON.stringify(page).includes('test.local'), 'the result page shows no personal details');
            // asking to pay the same order again answers "paid", and opens nothing
            const again = (await visitor('POST', '/api/pay/order', { token: data.payToken })).data;
            assert.deepEqual([again.status, again.url, gate.created], ['paid', '', 1]);

            // a paid order stays
            assert.equal((await o('DELETE', `/api/inquiries/${i._id}`)).status, 409);
            assert.ok(await Inquiry.exists({ _id: i._id }));
            const row = (await o('GET', '/api/v2/web-orders?state=all')).data.items.find((x) => x.id === String(i._id));
            assert.equal(row.paidOnline.amount, 1500);
        });

        await t.test('two programs in one order: each gets its own amount, payment and receipt', async () => {
            const [x, y] = [await course({ price: 700 }), await course({ price: 300.5 })];
            const { data } = await orderOf([x, y]);
            const { key } = (await visitor('POST', '/api/pay/order', { token: data.payToken })).data;
            const op = await opOf(key);
            assert.equal(op.amount, 1000.5);
            pay(op.invoiceId);
            assert.equal((await online.settle(op._id)).status, 'paid');
            const rows = await moneyIn((await opOf(key)).customer);
            assert.deepEqual(rows.map((r) => r.amount).sort((p, q) => p - q), [300.5, 700]);
            assert.equal(new Set(rows.map((r) => String(r.charge))).size, 2);
            const { data: page } = await visitor('GET', `/api/pay/status/${key}`);
            assert.equal(page.receipts.length, 2);
            // no open group: both wait for one
            assert.equal(await Enrollment.countDocuments({ customer: rows[0].customer, waitingSince: { $ne: null } }), 2);
        });

        await t.test('money that does not match is not recorded: management looks at it', async () => {
            const cases = { amount: { total_paid: 5 }, total: { total: 5, total_paid: 5 }, currency: { currency: 'EGP' }, ref: { pay_load: '{"ref":"NB-OTHER"}' }, key: { invoice_key: 'someone-else' } };
            for (const [name, over] of Object.entries(cases)) {
                const { data } = await orderOf([await course()]);
                const { key } = (await visitor('POST', '/api/pay/order', { token: data.payToken })).data;
                const op = await opOf(key);
                pay(op.invoiceId, over);
                const r = await online.settle(op._id);
                assert.deepEqual([r.status, r.attention], ['review', 'mismatch'], name);
                assert.equal(await F.Payment.countDocuments({ online: new RegExp(`^${op._id}`) }), 0, name);
                assert.equal((await visitor('GET', `/api/pay/status/${key}`)).data.status, 'recording', 'the customer is not told it failed');
                assert.equal((await online.settle(op._id)).status, 'review');
            }
            const list = (await o('GET', '/api/v2/online-payments?state=attention')).data;
            assert.equal(list.total, 5);
            assert.equal((await e('GET', '/api/v2/online-payments?state=attention')).status, 403);
            assert.equal((await o('POST', `/api/v2/online-payments/${list.items[0].id}/resolve`, { note: '' })).status, 400);
            assert.equal((await o('POST', `/api/v2/online-payments/${list.items[0].id}/resolve`, { note: 'اترد من لوحة فواتيرك' })).status, 200);
            assert.equal((await o('GET', '/api/v2/online-payments?state=attention')).data.attention, 4);
            assert.ok(await Notification.exists({ user: gm._id, type: 'online_payment_review' }));
        });

        await t.test('the same order sent twice is one order; another name, program or day is not', async () => {
            const [x, y] = [await course(), await course()];
            const who = { name: 'منى سعيد', phone: '+966511112222', email: `mona-${tag}@test.local` };
            const send = (courses, over = {}) => orderOf(courses, { ...who, ...over });
            const count = () => Inquiry.countDocuments({ email: who.email });
            assert.equal((await send([x])).status, 201);
            assert.equal((await send([x], { paymentMethod: 'bank', name: ' منى  سعيد ' })).status, 200);
            assert.equal(await count(), 1);
            assert.equal((await Inquiry.findOne({ email: who.email })).paymentMethod, 'bank');
            assert.equal((await send([y])).status, 201);
            assert.equal((await send([x], { name: 'ليلى سعيد' })).status, 201);
            await Course.updateOne({ _id: x._id }, { $set: { price: 999 } });
            assert.equal((await send([x])).status, 201);   // a new price is a new order
            assert.equal(await count(), 4);
        });

        await t.test('a customer pays the next installment, then the rest; nobody else can', async () => {
            const c = await file({ user: buyer._id, owner: emp._id });
            const mine = await F.Charge.create({ chargeNo: `CH-op-${n}`, customer: c._id, description: 'دبلوم', currency: 'SAR', listAmount: 1000, netAmount: 1000, owner: emp._id, installments: [{ no: 1, dueDate: new Date(), amount: 400 }, { no: 2, dueDate: new Date(Date.now() + 30 * 864e5), amount: 600 }] });
            assert.equal((await visitor('POST', '/api/v2/my/pay', { charge: mine._id })).status, 401);
            const others = await F.Charge.create({ chargeNo: `CH-op2-${n}`, customer: (await file())._id, description: 'x', currency: 'SAR', listAmount: 10, netAmount: 10 });
            assert.equal((await b('POST', '/api/v2/my/pay', { charge: others._id })).status, 404);

            const one = (await b('POST', '/api/v2/my/pay', { charge: mine._id, what: 'next', amount: 1 })).data;
            const op = await opOf(one.key);
            assert.equal(op.amount, 400);
            pay(op.invoiceId);
            assert.equal((await visitor('GET', `/api/pay/status/${one.key}`)).data.status, 'paid');
            const fin = (await b('GET', '/api/v2/my/finance')).data;
            assert.deepEqual([fin.byCurrency[0].paid, fin.byCurrency[0].remaining], [400, 600]);
            const p = await F.Payment.findOne({ customer: c._id }).lean();
            assert.equal(String(p.collectedBy), String(emp._id));
            assert.ok(await Notification.exists({ user: emp._id, type: 'online_payment' }));
            assert.ok(await Notification.exists({ user: buyer._id, type: 'payment_received' }));

            const two = (await b('POST', '/api/v2/my/pay', { charge: mine._id, what: 'all' })).data;
            const op2 = await opOf(two.key);
            assert.equal(op2.amount, 600);
            pay(op2.invoiceId);
            await online.settle(op2._id);
            assert.equal((await b('POST', '/api/v2/my/pay', { charge: mine._id })).data.code, 'NOTHING_OWED');
        });

        await t.test('a team leader sends a link: for an amount owed, or for a program at the agreed price', async () => {
            const team = await m('Team').create({ code: `OP-${n}`, nameAr: 'فريق', leader: boss._id });
            const [c, theirs] = [await file({ owner: emp._id, team: team._id }), await file()];
            const charge = await F.Charge.create({ chargeNo: `CH-op3-${n}`, customer: c._id, description: 'ماجستير', currency: 'SAR', listAmount: 5000, netAmount: 5000, owner: emp._id, installments: [{ no: 1, dueDate: new Date(), amount: 5000 }] });
            const l = await client(boss);
            assert.equal((await e('POST', '/api/v2/payment-links', { customer: c._id, charge: charge._id, amount: 5 })).data.code, 'LEADERS_ONLY');
            assert.equal((await l('POST', '/api/v2/payment-links', { customer: theirs._id, charge: charge._id, amount: 5 })).status, 404);
            assert.equal((await l('POST', '/api/v2/payment-links', { customer: c._id, charge: charge._id, amount: 5001 })).data.code, 'TOO_MUCH');
            assert.equal((await l('POST', '/api/v2/payment-links', { customer: c._id, charge: charge._id, amount: 0 })).status, 400);
            assert.equal((await b('POST', '/api/v2/payment-links', { customer: c._id, charge: charge._id, amount: 5 })).status, 403);
            const link = (await l('POST', '/api/v2/payment-links', { customer: c._id, charge: charge._id, amount: 1250 })).data.item;
            assert.match(link.link, /^https:\/\/site\.test\/pay\/[a-f0-9]{40}$/);
            assert.equal((await e('GET', `/api/v2/customers/${c._id}/payment-links`)).data.items.length, 1);

            const prog = await course({ price: 3000 });
            const deal = (await l('POST', '/api/v2/payment-links', { customer: c._id, program: prog._id, amount: 2200, currency: 'SAR' })).data.item;
            pay(deal.invoiceId);
            assert.equal((await e('POST', `/api/v2/online-payments/${deal.id}/check`)).data.item.status, 'paid');
            const enr = await Enrollment.findOne({ customer: c._id, program: prog._id }).lean();
            const made = await F.Charge.findOne({ enrollment: enr._id }).lean();
            assert.deepEqual([made.netAmount, made.currency], [2200, 'SAR']);
            // in the program with an amount now: a new link goes on that amount
            assert.equal((await l('POST', '/api/v2/payment-links', { customer: c._id, program: prog._id, amount: 100, currency: 'SAR' })).data.code, 'HAS_CHARGE');

            // cancelled, then paid on the page the customer still had open: the money is recorded all the same
            assert.equal((await e('POST', `/api/v2/online-payments/${link.id}/cancel`)).status, 403);
            assert.equal((await l('POST', `/api/v2/online-payments/${link.id}/cancel`)).status, 200);
            pay(link.invoiceId);
            await online.checkOpen();
            assert.equal((await OnlinePayment.findById(link.id)).status, 'paid');
            assert.equal((await F.Payment.findOne({ charge: charge._id })).amount, 1250);
            assert.equal((await l('POST', `/api/v2/online-payments/${link.id}/cancel`)).data.code, 'ALREADY_PAID');
        });

        await t.test('paid twice, more than owed, or on a cancelled amount: recorded, and management is told', async () => {
            const L = require('../../modules/finance/ledger');
            const c = await file({ owner: emp._id });
            const prog = await course({ price: 800 });
            // the employee had registered the customer and recorded the amount before the customer paid on the site
            const req = { ip: '', get: () => '', user: { id: String(emp._id), name: emp.name, role: 'employee', grants: {}, teamIds: [] } };
            const enr = await require('../../modules/learning/enrollmentController').createEnrollment(req, { customer: c, program: prog, owner: emp._id, waiting: true });
            const charge = await F.Charge.create({ chargeNo: `CH-op4-${n}`, customer: c._id, enrollment: enr._id, description: 'y', currency: 'SAR', listAmount: 800, netAmount: 800, installments: [{ no: 1, dueDate: new Date(), amount: 800 }] });
            const buy = async () => {
                const i = await Inquiry.create({ name: c.nameAr, phone: c.contact.phone, email: c.contact.email, inquiryType: 'طلب تسجيل', message: 'x', subject: 'x', customer: c._id, items: [{ course: prog._id, title: 'z', price: 800, finalPrice: 800, currency: 'SAR' }], total: 800, totals: [{ currency: 'SAR', amount: 800 }] });
                const op = await online.startOrder(i._id);
                pay(op.invoiceId);
                return online.settle(op._id);
            };
            assert.equal((await buy()).attention, '');
            assert.equal(await F.Charge.countDocuments({ enrollment: enr._id }), 1, 'no second charge');
            assert.equal((await L.chargeTotals([charge._id]))[String(charge._id)].applied, 800);
            const twice = await buy();
            assert.deepEqual([twice.status, twice.attention], ['paid', 'twice']);
            const extra = await F.Payment.findById(twice.payments[0]).lean();
            assert.deepEqual([extra.charge, extra.amount, extra.status], [null, 800, 'confirmed']);

            const gone = await F.Charge.create({ chargeNo: `CH-op5-${n}`, customer: c._id, description: 'w', currency: 'SAR', listAmount: 90, netAmount: 90, installments: [{ no: 1, dueDate: new Date(), amount: 90 }] });
            const op = await online.startCharge(gone, c, {});
            await F.Charge.updateOne({ _id: gone._id }, { $set: { status: 'cancelled' } });
            pay(op.invoiceId);
            assert.equal((await online.settle(op._id)).attention, 'unlinked');

            const less = await F.Charge.create({ chargeNo: `CH-op6-${n}`, customer: c._id, description: 'v', currency: 'SAR', listAmount: 90, netAmount: 90, installments: [{ no: 1, dueDate: new Date(), amount: 90 }] });
            const op2 = await online.startCharge(less, c, {});
            await F.Charge.updateOne({ _id: less._id }, { $set: { netAmount: 50 } });
            pay(op2.invoiceId);
            assert.equal((await online.settle(op2._id)).attention, 'over');
        });

        await t.test('a payment that could not be written down is told about, then recorded by the next check, once', async () => {
            const { data } = await orderOf([await course()]);
            const { key } = (await visitor('POST', '/api/pay/order', { token: data.payToken })).data;
            const op = await opOf(key);
            pay(op.invoiceId);
            const real = F.Payment.create;
            F.Payment.create = async () => { throw new Error('the database went away'); };
            let r = await online.settle(op._id).finally(() => { F.Payment.create = real; });
            assert.deepEqual([r.status, r.attention], ['recording', 'failed']);
            assert.equal(await F.Charge.countDocuments({ description: op.items[0].title }), 0, 'nothing half written');
            assert.equal((await online.settle(op._id)).status, 'recording');   // someone may still be on it
            await OnlinePayment.updateOne({ _id: op._id }, { $set: { claimedAt: new Date(Date.now() - 6 * 60 * 1000) } });
            await online.checkOpen();
            r = await opOf(key);
            assert.deepEqual([r.status, r.attention, r.payments.length], ['paid', '', 1]);
            assert.equal(await Enrollment.countDocuments({ customer: r.customer }), 1);
            // even forced back, the same money cannot be recorded a second time
            await OnlinePayment.updateOne({ _id: op._id }, { $set: { status: 'open' } });
            await online.settle(op._id);
            assert.equal((await moneyIn(r.customer)).length, 1);
        });

        await t.test('a closed month, a merged file, a deleted order: the money still finds its place', async () => {
            const { data } = await orderOf([await course({ price: 610 })]);
            const { key } = (await visitor('POST', '/api/pay/order', { token: data.payToken })).data;
            const op = await opOf(key);
            const into = await file({ owner: emp._id });
            await Customer.updateOne({ _id: op.customer }, { $set: { status: 'merged', mergedInto: into._id } });
            assert.equal((await o('DELETE', `/api/inquiries/${op.inquiry}`)).status, 200);
            const old = new Date(Date.now() - 45 * 864e5);
            await F.Period.create({ key: require('../../lib/money').periodKey(old), status: 'closed' });
            pay(op.invoiceId, { paid_at: old.toISOString() });
            assert.equal((await online.settle(op._id)).status, 'paid');
            const [p] = await F.Payment.find({ customer: into._id }).lean();
            assert.equal(p.amount, 610);
            assert.ok(Date.now() - p.paidAt < 60000);
        });

        await t.test('when the gateway is down or off, the order is still there and nothing is guessed', async () => {
            await require('../../models/RateHit').deleteMany({});   // the orders above used up this address's hour
            const { data } = await orderOf([await course()]);
            const { key } = (await visitor('POST', '/api/pay/order', { token: data.payToken })).data;
            gate.down = true;
            try {
                await OnlinePayment.updateOne({ key }, { $set: { checkedAt: null } });
                const s = (await visitor('GET', `/api/pay/status/${key}`)).data;
                assert.deepEqual([s.status, s.unsure], ['open', true]);
                const next = await orderOf([await course()]);
                assert.equal(next.status, 201);
                assert.equal((await visitor('POST', '/api/pay/order', { token: next.data.payToken })).data.code, 'GATEWAY_DOWN');
                const op = await opOf(key);
                assert.equal((await visitor('POST', '/api/pay/fawaterak/notice_json', noticeOf(op.invoiceId))).status, 500, 'they send it again');
            } finally { gate.down = false; }
            assert.equal((await visitor('POST', '/api/pay/order', { token: 'x' })).status, 403);
            assert.equal((await visitor('GET', `/api/pay/status/${'a'.repeat(40)}`)).status, 404);
            assert.equal((await visitor('GET', '/api/pay/status/x')).status, 404);
            process.env.FAWATERAK_API_KEY = '';
            try {
                assert.deepEqual((await visitor('GET', '/api/pay/options')).data, { on: false, test: false, applePay: false });
                const off = await orderOf([await course()]);
                assert.equal(off.data.payToken, undefined);
                assert.equal((await Inquiry.findOne({ email: `p${person}-${tag}@test.local` })).paymentMethod, 'service');
                assert.equal((await visitor('POST', '/api/pay/order', { token: data.payToken })).status, 503);
            } finally { process.env.FAWATERAK_API_KEY = KEY; }
            // two currencies in one order: not online
            const mixed = await orderOf([await course(), await course({ currency: 'EGP' })]);
            assert.equal(mixed.data.payToken, undefined);
        });
    } finally {
        globalThis.fetch = realFetch;
        server.close();
        await mongoose.connection.dropDatabase().catch(() => {});
        await mongoose.disconnect();
    }
});
