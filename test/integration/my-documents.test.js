// (28 Dec 2026) The customer's own receipts, statements and quotes on the website. Needs TEST_MONGO_URI.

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

test('a customer opens and downloads only their own valid papers', { skip }, async () => {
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
    const IssuedDocument = require('../../models/IssuedDocument');
    const F = require('../../models/finance');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});
    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const password = await bcrypt.hash('Test-password-123', 10);
    const person = async (name) => {
        const user = await User.create({ name, email: `${name}-${tag}@example.test`, password, role: 'customer', emailVerified: true });
        const file = await Customer.create({ internalId: `i-${name}-${tag}`, nameAr: name, customerNo: `NB-${name}-${tag}`, user: user._id });
        const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: user.email, password: 'Test-password-123' }) });
        assert.equal(r.status, 200);
        const cookie = r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
        return { user, file, get: async (url) => { const x = await fetch(base + url, { headers: { cookie } }); return { status: x.status, d: await x.json() }; } };
    };
    try {
        const a = await person('one');
        const b = await person('two');
        const doc = (no, status) => IssuedDocument.create({ kind: 'statement', no: `${no}-${tag}`, name: 'one', customer: a.file._id, status, issuedBy: a.user._id, issuedByName: 'staff', payments: [{ receiptNo: 'RC-1', amount: 5, currency: 'EGP' }], totals: [{ currency: 'EGP', amount: 5 }] });
        const good = await doc('ST-1', 'valid');
        const gone = await doc('ST-2', 'cancelled');
        const pay = (no, status) => F.Payment.collection.insertOne({ receiptNo: `${no}-${tag}`, customer: a.file._id, amount: 100, currency: 'EGP', method: 'cash', status, paidAt: new Date(), notes: 'internal note', createdAt: new Date() }).then((r) => r.insertedId);
        const paid = await pay('RC-1', 'confirmed');
        const waiting = await pay('RC-2', 'pending');

        const list = await a.get('/api/v2/my/documents');
        assert.deepEqual(list.d.items.map((x) => x.no), [good.no], 'a cancelled paper is not listed');
        const one = await a.get(`/api/v2/my/documents/${good._id}`);
        assert.equal(one.status, 200);
        assert.ok(one.d.verifyUrl.includes(good.no) && one.d.academy.nameAr);
        assert.equal(one.d.item.issuedByName, undefined);
        assert.equal((await a.get(`/api/v2/my/documents/${gone._id}`)).status, 404);

        const receipt = await a.get(`/api/v2/my/payments/${paid}`);
        assert.equal(receipt.status, 200);
        assert.equal(receipt.d.item.amount, 100);
        assert.ok(!JSON.stringify(receipt.d).includes('internal note'));
        assert.equal((await a.get(`/api/v2/my/payments/${waiting}`)).status, 404, 'no receipt before the payment is confirmed');
        assert.equal((await a.get('/api/v2/my/finance')).d.customer.customerNo, a.file.customerNo);

        assert.deepEqual((await b.get('/api/v2/my/documents')).d.items, []);
        assert.equal((await b.get(`/api/v2/my/documents/${good._id}`)).status, 404, 'another customer');
        assert.equal((await b.get(`/api/v2/my/payments/${paid}`)).status, 404, 'another customer');
        assert.equal((await fetch(`${base}/api/v2/my/documents/${good._id}`)).status, 401);
    } finally {
        server.close();
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    }
});
