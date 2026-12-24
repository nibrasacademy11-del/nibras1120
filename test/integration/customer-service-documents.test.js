// (8 Dec 2026) The customer service role (every customer file, certificates, statements and quotes,
// no money figures or staff management), and payment statements and price quotes with a QR check
// page that shows only what proves the document. Needs TEST_MONGO_URI.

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

test('customer service role, payment statements and price quotes', { skip }, async () => {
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
    const User = require('../../models/User');
    const Customer = require('../../models/Customer');
    const Course = require('../../models/Course');
    const IssuedDocument = require('../../models/IssuedDocument');
    const F = require('../../models/finance');
    const P = require('../../lib/permissions');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const owner = await User.create({ name: 'Owner', email: `cs-owner-${tag}@test.local`, password: hash, role: 'super_admin' });
    const cs = await User.create({ name: 'خدمة العملاء', email: `cs-cs-${tag}@test.local`, password: hash, role: 'customer_service' });
    const emp = await User.create({ name: 'Emp', email: `cs-emp-${tag}@test.local`, password: hash, role: 'employee' });
    const other = await User.create({ name: 'Other', email: `cs-other-${tag}@test.local`, password: hash, role: 'employee' });
    const cust = await Customer.create({ customerNo: `NB-5${String(Date.now()).slice(-8)}`, internalId: `cs-a-${tag}`, nameAr: 'سارة محمد أحمد', owner: other._id, status: 'customer', contact: { phone: '+966500000001', email: `cs-cu-${tag}@test.local` } });
    const prog = await Course.create({ titleAr: `دبلوم الاختبار ${tag}`, titleEn: 'Test Diploma', slug: `cs-${tag}`, type: 'diploma', specialty: 'إدارة', price: 2000, discountPercent: 10, currency: 'SAR' });
    const prog2 = await Course.create({ titleAr: `دورة الاختبار ${tag}`, slug: `cs2-${tag}`, type: 'course', specialty: 'إدارة', price: 500, currency: 'USD' });

    const call = async (method, url, { body, token } = {}) => {
        const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
        let data = null;
        try { data = await res.json(); } catch { data = null; }
        return { status: res.status, data };
    };
    const login = async (email) => (await call('POST', '/api/auth/app/login', { body: { email, password: pw } })).data.token;

    try {
        assert.equal(P.ROLE_LABELS.assistant.ar, 'المدير التنفيذي');
        assert.equal(P.ROLE_LABELS.customer_service.ar, 'مسؤول شؤون المتدربين');
        const tc = await login(cs.email);
        const te = await login(emp.email);
        const to = await login(owner.email);

        // the role: every customer file, but no money figures, staff or website
        const me = await call('GET', '/api/v2/me', { token: tc });
        assert.equal(me.data.user.roleLabel.ar, 'مسؤول شؤون المتدربين');
        assert.equal(me.data.grants['customers.view'], 'all');
        assert.equal(me.data.grants['certificates.create'], 'all');
        assert.ok(!me.data.grants['accounts.view'] && !me.data.grants['employees.update'] && !me.data.grants['website.manage']);
        assert.equal((await call('GET', `/api/v2/customers/${cust._id}`, { token: tc })).status, 200, 'another employee\'s customer opens');
        assert.equal((await call('GET', '/api/v2/certificates/manual/types', { token: tc })).status, 200, 'issues certificates by hand');
        assert.equal((await call('GET', '/api/v2/finance/summary', { token: tc })).status >= 403, true);
        // the owner can give the role
        const promoted = await User.create({ name: 'Promoted', email: `cs-pro-${tag}@test.local`, password: hash, role: 'employee' });
        const role = await call('POST', `/api/v2/users/${promoted._id}/role`, { token: to, body: { role: 'customer_service' } });
        assert.equal(role.status, 200, JSON.stringify(role.data));
        assert.equal((await User.findById(promoted._id).lean()).role, 'customer_service');

        // a price quote: name and phone, today's prices, an extra discount, one total per currency
        assert.equal((await call('POST', '/api/v2/issued-documents', { token: te, body: { kind: 'quote', name: 'x', phone: '1', programs: [String(prog._id)] } })).status, 403, 'employees do not issue');
        assert.equal((await call('POST', '/api/v2/issued-documents', { token: tc, body: { kind: 'quote', name: 'علي', programs: [String(prog._id)] } })).data.code, 'NAME_PHONE');
        const q = await call('POST', '/api/v2/issued-documents', { token: tc, body: { kind: 'quote', name: 'علي حسن محمود', phone: '01001234567', programs: [String(prog._id), String(prog2._id)], discountPercent: 10, validDays: 7 } });
        assert.equal(q.status, 201, JSON.stringify(q.data));
        assert.match(q.data.item.no, /^QT-\d{6}$/);
        const sar = q.data.item.totals.find((x) => x.currency === 'SAR');
        assert.equal(sar.amount, 1620, '2000 less the program 10% then 10% more');
        assert.equal(q.data.item.totals.find((x) => x.currency === 'USD').amount, 450);
        assert.ok(q.data.verifyUrl.includes(`no=${q.data.item.no}`) && q.data.verifyUrl.includes('k='));

        // a course with two prices is quoted with the certificate that was chosen
        const two = await Course.create({ titleAr: `دورة بشهادتين ${tag}`, slug: `cs-two-${tag}`, type: 'course', specialty: 'إدارة', price: 1200, pdfPrice: 800, currency: 'SAR' });
        const quoteTwo = (pdf) => call('POST', '/api/v2/issued-documents', { token: tc, body: { kind: 'quote', name: 'علي حسن محمود', phone: '01001234567', programs: [String(two._id)], pdf } });
        assert.equal((await quoteTwo([])).data.item.totals[0].amount, 1200);
        // the staff list carries the second price, which is what offers the choice
        const listed = await call('GET', '/api/v2/programs?limit=500', { token: tc });
        assert.equal(listed.data.items.find((p) => p._id === String(two._id)).pdfPrice, 800);
        const pdfQuote = (await quoteTwo([String(two._id)])).data.item;
        assert.equal(pdfQuote.totals[0].amount, 800);
        assert.match(pdfQuote.items[0].titleAr, /شهادة PDF فقط/);

        // the public check: genuine, a partial name, never the phone; a wrong key finds nothing
        const k = new URL(q.data.verifyUrl).searchParams.get('k');
        const v = await call('GET', `/api/v2/public/documents/${q.data.item.no}?k=${k}`);
        assert.equal(v.status, 200);
        assert.equal(v.data.kind, 'quote');
        assert.equal(v.data.name, 'علي ح.');
        assert.ok(!JSON.stringify(v.data).includes('01001234567'), 'the phone is not shown');
        assert.equal((await call('GET', `/api/v2/public/documents/${q.data.item.no}?k=wrong`)).status, 404);

        // a payment statement: needs confirmed payments; paid minus refunds, per currency
        assert.equal((await call('POST', '/api/v2/issued-documents', { token: tc, body: { kind: 'statement', customer: String(cust._id) } })).data.code, 'NO_PAYMENTS');
        const acct = new mongoose.Types.ObjectId();
        await F.Payment.create({ receiptNo: `RC-T${tag}1`, customer: cust._id, account: acct, method: 'cash', amount: 1000, currency: 'SAR', paidAt: new Date(), period: '2026-12', recordedBy: owner._id, status: 'confirmed', refundedAmount: 100 });
        await F.Payment.create({ receiptNo: `RC-T${tag}2`, customer: cust._id, account: acct, method: 'cash', amount: 300, currency: 'SAR', paidAt: new Date(), period: '2026-12', recordedBy: owner._id, status: 'pending' });
        const s = await call('POST', '/api/v2/issued-documents', { token: tc, body: { kind: 'statement', customer: String(cust._id), addressedTo: 'جهة العمل' } });
        assert.equal(s.status, 201, JSON.stringify(s.data));
        assert.match(s.data.item.no, /^ST-\d{6}$/);
        assert.equal(s.data.item.payments.length, 1, 'only confirmed payments');
        assert.deepEqual(s.data.item.totals, [{ currency: 'SAR', amount: 900 }]);
        assert.equal(s.data.item.customerNo, cust.customerNo);

        // the list and the cancel
        const list = await call('GET', '/api/v2/issued-documents?q=' + encodeURIComponent(cust.customerNo), { token: tc });
        assert.equal(list.data.items.length, 1);
        assert.equal((await call('POST', `/api/v2/issued-documents/${s.data.item._id}/cancel`, { token: tc, body: { reason: 'اتطبعت غلط' } })).status, 200);
        const k2 = new URL(s.data.verifyUrl).searchParams.get('k');
        assert.equal((await call('GET', `/api/v2/public/documents/${s.data.item.no}?k=${k2}`)).data.status, 'cancelled');
    } finally {
        await IssuedDocument.deleteMany({ $or: [{ customer: cust._id }, { name: 'علي حسن محمود' }] });
        await F.Payment.deleteMany({ customer: cust._id }).catch(() => {});
        await Course.deleteMany({ _id: { $in: [prog._id, prog2._id] } });
        await Customer.deleteMany({ _id: cust._id });
        await User.deleteMany({ email: new RegExp(`cs-.*-${tag}@test.local`) });
        server.close();
        await mongoose.disconnect();
    }
});
