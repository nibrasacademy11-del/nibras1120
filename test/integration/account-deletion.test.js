// (28 Dec 2026) A customer deletes their own account: the password is asked for, 30 days pass in which
// it works and can be kept, then the personal data is erased while the payments, the file's number and
// issued certificates stay. Needs TEST_MONGO_URI.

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

test('account deletion', { skip }, async (t) => {
    Object.assign(process.env, { MONGO_URI: TEST_URI, JWT_SECRET: `integration-${Math.random()}`, EMAIL_USER: '', EMAIL_PASS: '', ADMIN_EMAIL: '', ADMIN_PASSWORD: '', MAIL_CAPTURE: '1', JOBS: 'off' });
    const mongoose = require('mongoose');
    const bcrypt = require('bcryptjs');
    const app = require('../../server.js');
    const M = (x) => require(`../../models/${x}`);
    const mail = require('../../lib/mail');
    const storage = require('../../lib/storage');
    const del = require('../../modules/core/accountDeletion');
    await require('../../config/db')();
    await M('RateHit').deleteMany({});
    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    t.after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); server.close(); });

    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const mk = (role, name = role) => M('User').create({ name: `${name} ${tag}`, email: `del-${name}-${tag}@test.local`, phone: '0501234567', password: hash, role, emailVerifiedAt: new Date() });
    const client = async (u) => {
        const jar = {};
        const call = async (method, url, body) => {
            const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') }, body: body ? JSON.stringify(body) : undefined });
            for (const c of res.headers.getSetCookie()) { const [pair] = c.split(';'); const i = pair.indexOf('='); jar[pair.slice(0, i)] = pair.slice(i + 1); }
            return { status: res.status, data: await res.json().catch(() => null) };
        };
        call.login = await call('POST', '/api/auth/login', { email: u.email, password: pw });
        return call;
    };

    const owner = await mk('super_admin', 'owner');
    const seller = await mk('employee', 'seller');
    const user = await mk('customer', 'sara');
    const other = await mk('customer', 'other');
    const F = require('../../models/finance');
    const oid = () => new mongoose.Types.ObjectId();
    const customer = await M('Customer').create({
        customerNo: `NB-${tag}`, internalId: `i-${tag}`, nameAr: 'سارة أحمد', nameEn: 'Sara Ahmed', user: user._id, owner: seller._id, status: 'customer', country: 'السعودية',
        contact: { phone: '0501234567', phoneNorm: '966501234567', email: user.email, address: 'Riyadh' }, identity: { nationality: 'سعودية', nationalIdEnc: 'x', nationalIdIdx: `idx-${tag}`, nationalIdLast4: '1234' }
    });
    const merged = await M('Customer').create({ customerNo: `NB-${tag}-old`, internalId: `o-${tag}`, nameAr: 'سارة القديمة', status: 'merged', mergedInto: customer._id, archived: true, contact: { phone: '0509999999' } });
    const bystander = await M('Customer').create({ customerNo: `NB-${tag}-2`, internalId: `b-${tag}`, nameAr: 'عميل آخر', user: other._id, contact: { phone: '0507777777', email: other.email } });
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
    const [doc, chat, slip] = [await storage.put(png), await storage.put(png), await storage.put(png)];
    await M('CustomerDocument').create({ customer: customer._id, title: 'هوية', createdBy: seller._id, versions: [{ version: 1, storageKey: doc.key, filename: 'id.png', mimetype: 'image/png', size: 48, uploadedBy: seller._id }] });
    await M('CustomerNote').create([{ customer: customer._id, body: 'رقمها الخاص', author: seller._id }, { customer: bystander._id, body: 'ملاحظة تبقى', author: seller._id }]);
    const receipt = await M('TransferReceipt').create({ customer: customer._id, from: 'profile', name: 'سارة أحمد', phone: '0501234567', status: 'recorded', file: { storageKey: slip.key, mimetype: 'image/png' } });
    const order = await M('Inquiry').create({ name: 'سارة أحمد', phone: '0501234567', email: user.email, message: 'أريد التسجيل', total: 900, customer: customer._id });
    const cohort = oid();
    const msg = await M('GroupMessage').create({ cohort, author: user._id, authorName: 'سارة أحمد', text: 'رقمي 0501234567', file: { name: 'a.png', key: chat.key, mimetype: 'image/png', size: 48 } });
    const reply = await M('GroupMessage').create({ cohort, author: other._id, authorName: 'آخر', text: 'أهلاً', likes: [user._id, seller._id], replyTo: { message: msg._id, name: 'سارة أحمد', text: 'رقمي 0501234567' } });
    // straight into the collections: only that they are left alone matters here
    const pay = (await F.Payment.collection.insertOne({ receiptNo: `R-${tag}`, customer: customer._id, amount: 900, currency: 'SAR', status: 'confirmed' })).insertedId;
    const cert = (await M('Certificate').collection.insertOne({ cert_num: `C-${tag}`, trainee_name: 'سارة أحمد', program_name: 'دبلوم', status: 'Valid', customer: customer._id, userId: user._id, delivery: { emailedTo: user.email } })).insertedId;

    const sara = await client(user);
    const run = (days) => del.runDue(new Date(Date.now() + days * 86400000));

    await t.test('the password is needed, and staff cannot use it', async () => {
        assert.equal((await fetch(`${base}/api/v2/me/deletion`, { method: 'POST' })).status, 401);
        assert.equal((await sara('POST', '/api/v2/me/deletion', { password: 'wrong' })).status, 401);
        assert.equal((await M('User').findById(user._id)).deletion.dueAt, null);
        const s = await client(seller);
        assert.equal((await s('POST', '/api/v2/me/deletion', { password: pw })).status, 403);
    });

    await t.test('asking sets a date 30 days away, once; people are told; the account still works', async () => {
        const a = await sara('POST', '/api/v2/me/deletion', { password: pw });
        assert.equal(a.status, 200, JSON.stringify(a.data));
        const days = (new Date(a.data.deletion.dueAt) - Date.now()) / 86400000;
        assert.ok(days > 29.9 && days <= 30, String(days));
        assert.equal((await sara('POST', '/api/v2/me/deletion', { password: pw })).data.deletion.dueAt, a.data.deletion.dueAt);
        assert.equal((await sara('GET', '/api/auth/me')).data.user.deletion.dueAt, a.data.deletion.dueAt);
        assert.equal((await sara('GET', '/api/v2/me')).data.user.deletion.dueAt, a.data.deletion.dueAt);
        for (const u of [owner, seller]) assert.equal(await M('Notification').countDocuments({ user: u._id, type: 'account_deletion' }), 1);
        assert.ok(mail.outbox.some((x) => x.to === user.email && /حذف/.test(x.subject)));
        assert.deepEqual(await run(29), { due: 0, erased: 0 });
    });

    await t.test('the customer can change their mind', async () => {
        assert.equal((await sara('DELETE', '/api/v2/me/deletion')).data.deletion, null);
        assert.deepEqual(await run(400), { due: 0, erased: 0 });
        assert.equal((await M('User').findById(user._id)).status, 'active');
    });

    await t.test('after 30 days the personal data is gone', async () => {
        assert.equal((await sara('POST', '/api/v2/me/deletion', { password: pw })).status, 200);
        assert.deepEqual(await run(31), { due: 1, erased: 1 });
        const u = (await M('User').findById(user._id)).toObject();
        assert.ok(u.deletedAt && u.status === 'disabled' && !u.phone && /@deleted\.invalid$/.test(u.email));
        const files = await M('Customer').find({ _id: { $in: [customer._id, merged._id] } }).lean();
        const left = JSON.stringify([u, files, await M('Inquiry').findById(order._id).lean(), await M('TransferReceipt').findById(receipt._id).lean(), await M('GroupMessage').find({ cohort }).lean(), await M('CustomerEvent').find({ customer: customer._id }).lean()]);
        for (const x of ['سارة', 'Sara', '0501234567', '966501234567', '0509999999', user.email, 'Riyadh', `idx-${tag}`]) assert.ok(!left.includes(x), `still there: ${x}`);
        assert.equal(await M('CustomerDocument').countDocuments({ customer: customer._id }), 0);
        assert.equal(await M('CustomerNote').countDocuments({ customer: customer._id }), 0);
        assert.equal(await storage.get(doc.key), null);
        assert.equal(await storage.get(chat.key), null);
        assert.equal((await sara('GET', '/api/auth/me')).status, 401);
        assert.notEqual((await client(user)).login.status, 200);
        assert.deepEqual(await run(32), { due: 0, erased: 0 });
    });

    await t.test('the accounts, the file number, certificates and other people stay', async () => {
        const p = await F.Payment.collection.findOne({ _id: pay });
        assert.equal(p.amount, 900);
        assert.equal((await M('Customer').findById(customer._id)).customerNo, `NB-${tag}`);
        assert.equal((await M('Customer').findById(merged._id)).status, 'merged');
        assert.ok(await storage.get(slip.key));
        const c = await M('Certificate').collection.findOne({ _id: cert });
        assert.equal(c.trainee_name, 'سارة أحمد');
        assert.equal(c.userId, null);
        const r = await M('GroupMessage').findById(reply._id).lean();
        assert.equal(r.text, 'أهلاً');
        assert.deepEqual(r.likes.map(String), [String(seller._id)]);
        assert.equal((await M('Customer').findById(bystander._id)).nameAr, 'عميل آخر');
        assert.equal(await M('CustomerNote').countDocuments({ customer: bystander._id }), 1);
        assert.equal((await M('User').findById(other._id)).status, 'active');
    });

    await t.test('the same email can sign up again', async () => {
        const again = await M('User').create({ name: 'Sara again', email: user.email, password: hash, role: 'customer' });
        assert.ok(again._id);
    });
});
