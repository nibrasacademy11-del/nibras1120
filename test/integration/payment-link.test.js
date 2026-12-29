// (29 Dec 2026) A payment link made for a customer by a team leader or above: in the customer's name, phone
// and email, sent by the academy's own email, opened on the academy's website, recorded when it is paid.
// With a stand-in for Fawaterak. Needs TEST_MONGO_URI.

const test = require('node:test');
const assert = require('node:assert/strict');
const { skip, start } = require('../support/app');

test('a payment link for a customer', { skip }, async (t) => {
    const KEY = 'link-test-key';
    Object.assign(process.env, { FAWATERAK_API_KEY: KEY, FAWATERAK_MODE: 'test', SITE_URL: 'https://site.test', JOBS: 'off' });
    const gate = { invoices: new Map(), next: 7000 };
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, o = {}) => {
        const u = String(url);
        if (!u.startsWith('https://staging.fawaterk.com/')) return realFetch(url, o);
        const answer = (body) => new Response(JSON.stringify({ status: 'success', data: body }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        if (u.endsWith('/createInvoiceLink')) {
            const b = JSON.parse(o.body);
            const id = String(gate.next += 1);
            gate.invoices.set(id, { invoice_id: Number(id), invoice_key: `key${id}`, currency: b.currency, total: b.cartTotal, total_paid: 0, paid: 0, paid_at: null, payment_method: null, commission: 0, pay_load: JSON.stringify(b.payLoad), sent: b });
            return answer({ url: `https://staging.fawaterk.com/lk/${id}`, invoiceKey: `key${id}`, invoiceId: Number(id) });
        }
        return answer(gate.invoices.get(u.split('/').pop()));
    };
    const a = await start();
    const F = require('../../models/finance');
    const [OnlinePayment, Customer, Course, Team, Notification] = ['OnlinePayment', 'Customer', 'Course', 'Team', 'Notification'].map(a.model);
    const n = a.tag;
    const pay = (id) => { const i = gate.invoices.get(String(id)); Object.assign(i, { paid: 1, total_paid: i.total, paid_at: new Date(Date.now() - 1000).toISOString(), payment_method: 'Mastercard-Visa' }); };
    let no = 0;
    const charge = (c, amount = 1500, over = {}) => F.Charge.create({ chargeNo: `CH-pl-${n}-${++no}`, customer: c._id, description: 'دبلوم إدارة الموارد البشرية', currency: 'SAR', listAmount: amount, netAmount: amount, installments: [{ no: 1, dueDate: new Date(), amount: 500 }, { no: 2, dueDate: new Date(Date.now() + 30 * 864e5), amount: amount - 500 }], ...over });
    const mails = () => a.mail.outbox.filter((x) => x.kind === 'payment-link');

    try {
        const [owner, gm, manager, leader, other, service, emp] = [await a.user('super_admin', 'Owner'), await a.user('assistant', 'Gm'), await a.user('team_manager', 'Manager'), await a.user('team_leader', 'Leader'), await a.user('team_leader', 'Other'), await a.user('customer_service', 'Service'), await a.user('employee', 'Emp')];
        const team = await Team.create({ code: `PL-${n}`, nameAr: 'فريق الموارد', leader: leader._id, manager: manager._id });
        await Team.create({ code: `PM-${n}`, nameAr: 'فريق تاني', leader: other._id });
        const [o, g, m, l, x, s, e, visitor] = [await a.login(owner), await a.login(gm), await a.login(manager), await a.login(leader), await a.login(other), await a.login(service), await a.login(emp), a.client()];
        const file = (name, over = {}) => a.customer(name, { owner: emp._id, team: team._id, ...over });
        const mona = await file('منى سالم', { contact: { phone: '+966551234567', email: `mona-${n}@test.local` } });
        const owed = await charge(mona);
        const make = (who, body) => who('POST', '/api/v2/payment-links', { customer: mona._id, charge: owed._id, ...body });

        await t.test('team leaders and above make one; nobody else', async () => {
            for (const [who, name] of [[e, 'employee'], [s, 'customer service']]) assert.equal((await make(who, { amount: 100 })).status, 403, name);
            assert.equal((await make(visitor, { amount: 100 })).status, 401);
            assert.equal((await make(x, { amount: 100 })).status, 404, 'the leader of another team does not see this customer');
            for (const [who, amount] of [[o, 101], [g, 102], [m, 103], [l, 104]]) assert.equal((await make(who, { amount })).status, 201, String(amount));
            assert.equal((await e('GET', `/api/v2/customers/${mona._id}/payment-links`)).data.canMake, false);
            assert.equal(mails().length, 0, 'nothing is sent unless it is asked for');
        });

        let link;
        await t.test('it starts from the customer: name, phone, email and what is still owed', async () => {
            const { data } = await l('GET', `/api/v2/customers/${mona._id}/payment-links`);
            assert.deepEqual([data.on, data.canMake], [true, true]);
            assert.deepEqual(data.payer, { name: 'منى سالم', phone: '+966551234567', email: `mona-${n}@test.local`, country: '' });
            assert.deepEqual(data.owed.map((w) => [w.all, w.next, w.currency]), [[1500, 500, 'SAR']]);
        });

        await t.test('the academy emails it: its own address, the amount, the name', async () => {
            const { status, data } = await make(l, { amount: 500, email: true });
            assert.equal(status, 201);
            assert.equal(data.emailed, true);
            link = data.item;
            assert.match(link.link, /^https:\/\/site\.test\/pay\/[a-f0-9]{40}$/);
            assert.deepEqual([link.emailed.to, link.emailed.times], [`mona-${n}@test.local`, 1]);
            assert.ok(!JSON.stringify(data).includes('fawaterk.com'), 'the gateway address is not what gets shared');
            const [mail] = mails();
            assert.equal(mail.to, `mona-${n}@test.local`);
            for (const part of ['منى سالم', 'دبلوم إدارة الموارد البشرية', '500 ريال سعودي', link.link]) assert.ok(mail.html.includes(part), part);
            assert.ok(mail.subject.includes('500 ريال سعودي'));
            // on their invoice too
            const sent = gate.invoices.get(link.invoiceId).sent;
            assert.deepEqual([sent.customer.first_name, sent.customer.last_name, sent.customer.phone, sent.customer.email, sent.sendEmail], ['منى', 'سالم', '+966551234567', `mona-${n}@test.local`, false]);
            assert.ok((await l('GET', `/api/v2/customers/${mona._id}/timeline`)).data.items.some((i) => i.summary === `Online payment link: 500 SAR, emailed to mona-${n}@test.local`));
        });

        await t.test('the link opens the page on the website, which shows whose it is without giving their contacts away', async () => {
            const key = link.link.split('/').pop();
            const r = await realFetch(`${a.base}/pay/${key}`, { redirect: 'manual' });
            assert.deepEqual([r.status, r.headers.get('location')], [302, `/pages/ar/payment.html?p=${key}`]);
            assert.equal((await realFetch(`${a.base}/pay/%3Cscript%3E`, { redirect: 'manual' })).headers.get('location'), '/pages/ar/payment.html?p=');
            const { data } = await visitor('GET', `/api/pay/status/${key}`);
            assert.deepEqual([data.status, data.amount, data.payer.name, data.payer.phone], ['open', 500, 'منى سالم', '•••• 4567']);
            assert.match(data.payer.email, /^m•••@/);
            assert.ok(data.url.startsWith('https://staging.fawaterk.com/'));
            assert.ok(!JSON.stringify(data).includes('551234567'));
        });

        await t.test('asked for again it is the same link; with a corrected name or email a new one takes its place', async () => {
            const again = (await make(g, { amount: 500 })).data.item;
            assert.equal(again.id, link.id);
            const fixed = (await make(l, { amount: 500, payer: { name: ' منى  سالم أحمد ', phone: '٠٥٥١٢٣٤٥٦٧', email: ` NEW-${n}@Test.local ` } })).data.item;
            assert.notEqual(fixed.id, link.id);
            assert.deepEqual(fixed.payer, { name: 'منى سالم أحمد', phone: '0551234567', email: `new-${n}@test.local` });
            assert.equal((await OnlinePayment.findById(link.id)).status, 'cancelled');
            const stored = await Customer.findById(mona._id).lean();
            assert.deepEqual([stored.nameAr, stored.contact.email], ['منى سالم', `mona-${n}@test.local`], 'the file itself is not changed');
            link = fixed;
        });

        await t.test('a wrong phone or email is refused, and there is no email without an address', async () => {
            for (const [payer, code] of [[{ name: 'x' }, 'PAYER_NAME'], [{ phone: '12' }, 'PAYER_PHONE'], [{ phone: 'اتصل بيا' }, 'PAYER_PHONE'], [{ email: 'mona@' }, 'PAYER_EMAIL'], [{ email: { $ne: '' } }, 'PAYER_EMAIL']]) {
                const r = await make(l, { amount: 200, payer, email: true });
                assert.equal(r.status, 400, JSON.stringify(payer));
                if (!payer.email || typeof payer.email === 'string') assert.equal(r.data.code, code, JSON.stringify(payer));
            }
            const none = await file('بدون إيميل', { contact: { phone: '+966559999999' } });
            const its = await charge(none, 900);
            assert.equal((await l('POST', '/api/v2/payment-links', { customer: none._id, charge: its._id, amount: 900, email: true })).data.code, 'PAYER_EMAIL');
            assert.equal((await l('POST', '/api/v2/payment-links', { customer: none._id, charge: its._id, amount: 900 })).status, 201, 'to share by WhatsApp');
        });

        await t.test('it is sent again, to the same address or another one', async () => {
            const before = mails().length;
            assert.equal((await e('POST', `/api/v2/online-payments/${link.id}/email`)).status, 403);
            assert.equal((await x('POST', `/api/v2/online-payments/${link.id}/email`)).status, 404);
            assert.equal((await l('POST', `/api/v2/online-payments/${link.id}/email`)).data.item.emailed.to, `new-${n}@test.local`);
            const other = (await l('POST', `/api/v2/online-payments/${link.id}/email`, { email: `work-${n}@test.local` })).data.item;
            assert.deepEqual([other.emailed.to, other.emailed.times, other.link], [`work-${n}@test.local`, 2, link.link]);
            assert.equal((await l('POST', `/api/v2/online-payments/${link.id}/email`, { email: 'x' })).status, 400);
            assert.equal(mails().length, before + 2);
        });

        await t.test('paid: recorded by itself, and whoever made the link is told', async () => {
            pay(link.invoiceId);
            await OnlinePayment.updateOne({ _id: link.id }, { $set: { checkedAt: null } });   // looked at a moment ago, above
            assert.equal((await visitor('GET', `/api/pay/status/${link.link.split('/').pop()}`)).data.status, 'paid');
            const [p] = await F.Payment.find({ customer: mona._id }).lean();
            assert.deepEqual([p.amount, p.status, String(p.charge)], [500, 'confirmed', String(owed._id)]);
            for (const u of [leader, manager, owner, gm, emp]) assert.equal(await Notification.countDocuments({ user: u._id, type: 'online_payment' }), 1, u.name);
            assert.equal((await l('POST', `/api/v2/online-payments/${link.id}/email`)).data.code, 'ALREADY_PAID');
            const c = (await l('GET', `/api/v2/customers/${mona._id}/payment-links`)).data;
            assert.deepEqual(c.owed.map((w) => [w.all, w.next]), [[1000, 1000]]);
        });

        await t.test('a customer without an email in the file gets the receipt where the link went', async () => {
            const c = await file('نورة', { contact: { phone: '+966558888888' } });
            const prog = await Course.create({ titleAr: 'برنامج القيادة', titleEn: 'Leadership', slug: `pl-${n}`, type: 'course', specialty: 'إدارة', price: 2000, currency: 'SAR', status: 'available' });
            const deal = (await l('POST', '/api/v2/payment-links', { customer: c._id, program: prog._id, amount: 1800, currency: 'SAR', payer: { email: `noura-${n}@test.local` }, email: true })).data.item;
            pay(deal.invoiceId);
            assert.equal((await e('POST', `/api/v2/online-payments/${deal.id}/check`)).data.item.status, 'paid');
            const receipt = a.mail.outbox.filter((y) => y.kind === 'payment-receipt' && y.to === `noura-${n}@test.local`);
            assert.equal(receipt.length, 1);
        });

        await t.test('the list: a leader sees the links of their own customers, the management sees all', async () => {
            const away = await a.customer('عميل فريق تاني', { team: (await Team.findOne({ leader: other._id }))._id, contact: { phone: '+966557777777', email: `away-${n}@test.local` } });
            const its = await charge(away, 700);
            assert.equal((await x('POST', '/api/v2/payment-links', { customer: away._id, charge: its._id, amount: 700 })).status, 201);
            const names = async (who) => new Set((await who('GET', '/api/v2/online-payments?state=all')).data.items.map((i) => i.customer.name));
            assert.ok(!(await names(l)).has('عميل فريق تاني'));
            assert.deepEqual([...await names(x)], ['عميل فريق تاني']);
            for (const who of [o, g]) assert.ok((await names(who)).has('عميل فريق تاني') && (await names(who)).has('منى سالم'));
            assert.ok((await names(m)).has('منى سالم') && !(await names(m)).has('عميل فريق تاني'));
            assert.equal((await e('GET', '/api/v2/online-payments')).status, 403);
            assert.equal((await l('GET', '/api/v2/online-payments?state=all')).data.canMake, true);
        });

        await t.test('withdrawn: the page says it ended, and it cannot be sent', async () => {
            const c = await file('سعود', { contact: { phone: '+966556666666', email: `saud-${n}@test.local` } });
            const its = await charge(c, 600);
            const made = (await l('POST', '/api/v2/payment-links', { customer: c._id, charge: its._id, amount: 600 })).data.item;
            assert.equal((await e('POST', `/api/v2/online-payments/${made.id}/cancel`)).status, 403);
            assert.equal((await l('POST', `/api/v2/online-payments/${made.id}/cancel`)).status, 200);
            const { data } = await visitor('GET', `/api/pay/status/${made.link.split('/').pop()}`);
            assert.deepEqual([data.status, data.url], ['cancelled', '']);
            assert.equal((await l('POST', `/api/v2/online-payments/${made.id}/email`)).data.code, 'LINK_ENDED');
        });

        await t.test('before the keys are there: everything is ready, and nothing is made', async () => {
            process.env.FAWATERAK_API_KEY = '';
            try {
                const { data } = await l('GET', `/api/v2/customers/${mona._id}/payment-links`);
                assert.deepEqual([data.on, data.canMake, data.payer.name, data.owed.length], [false, true, 'منى سالم', 1]);
                assert.deepEqual([(await make(l, { amount: 100 })).status, (await make(l, { amount: 100 })).data.code], [503, 'ONLINE_OFF']);
                assert.equal((await l('GET', '/api/v2/online-payments')).data.on, false);
            } finally { process.env.FAWATERAK_API_KEY = KEY; }
            assert.equal((await make(l, { amount: 100 })).status, 201, 'on again as soon as the keys are');
        });
    } finally {
        globalThis.fetch = realFetch;
        await a.stop();
    }
});
