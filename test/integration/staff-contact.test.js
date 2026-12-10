// (9 Dec 2026) Every staff member keeps their own WhatsApp number, which visitors who came through
// their link reach from the website; team leaders and above connect their own mailbox and email
// customers from the portal under their own name, each email logged in the file. Needs TEST_MONGO_URI.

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

test('staff WhatsApp numbers, referral WhatsApp and team leaders emailing customers', { skip }, async () => {
    process.env.MONGO_URI = TEST_URI;
    process.env.JWT_SECRET = 'integration-' + Math.random();
    process.env.EMAIL_USER = '';
    process.env.EMAIL_PASS = '';
    process.env.ADMIN_EMAIL = '';
    process.env.ADMIN_PASSWORD = '';
    process.env.MAIL_CAPTURE = '1';
    process.env.STAFF_MAIL_DOMAIN = 'nibras-ac.com';
    const mongoose = require('mongoose');
    const bcrypt = require('bcryptjs');
    const app = require('../../server.js');
    const mail = require('../../lib/mail');
    const User = require('../../models/User');
    const Customer = require('../../models/Customer');
    const Communication = require('../../models/Communication');
    const AuditLog = require('../../models/AuditLog');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const owner = await User.create({ name: 'مالك التجربة', email: `sc-owner-${tag}@test.local`, password: hash, role: 'super_admin' });
    const leader = await User.create({ name: 'قائد التجربة', email: `sc-lead-${tag}@test.local`, password: hash, role: 'team_leader' });
    const emp = await User.create({ name: 'موظف التجربة', email: `sc-emp-${tag}@test.local`, password: hash, role: 'employee' });
    const cust = await Customer.create({ customerNo: `NB-7${String(Date.now()).slice(-8)}`, internalId: `sc-a-${tag}`, nameAr: 'عميل الإيميل', owner: emp._id, status: 'lead', contact: { email: `sc-cu-${tag}@test.local` } });
    const noMail = await Customer.create({ customerNo: `NB-6${String(Date.now()).slice(-8)}`, internalId: `sc-b-${tag}`, nameAr: 'عميل بلا إيميل', owner: emp._id, status: 'lead' });
    const box = `sc${tag}@nibras-ac.com`;

    const client = () => {
        const jar = {};
        const c = async (method, url, body, { redirect = 'follow' } = {}) => {
            const res = await fetch(base + url, { method, redirect, headers: { 'Content-Type': 'application/json', Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') }, body: body ? JSON.stringify(body) : undefined });
            for (const ck of res.headers.getSetCookie()) {
                const [pair] = ck.split(';');
                const [k, v] = pair.split('=');
                if (v === '') delete jar[k];
                else jar[k] = v;
            }
            let data = null;
            try { data = await res.json(); } catch { data = null; }
            return { status: res.status, data };
        };
        c.jar = jar;
        return c;
    };
    const login = async (email) => {
        const c = client();
        await c('POST', '/api/auth/login', { email, password: pw });
        return c;
    };

    try {
        const o = await login(owner.email);
        const ld = await login(leader.email);
        const e = await login(emp.email);

        // WhatsApp: every staff member, cleaned to digits with the country code
        assert.equal((await e('PUT', '/api/v2/me/whatsapp', { whatsapp: '12' })).data.code, 'BAD_NUMBER');
        const set = await e('PUT', '/api/v2/me/whatsapp', { whatsapp: '0100 123 4567' });
        assert.equal(set.status, 200, JSON.stringify(set.data));
        assert.equal(set.data.whatsapp, '201001234567');
        const mineE = await e('GET', '/api/v2/me/contact');
        assert.equal(mineE.data.whatsapp, '201001234567');
        assert.equal(mineE.data.canMailbox, false, 'employees have no mailbox');
        assert.ok(await AuditLog.exists({ action: 'staff.whatsapp_set', resourceId: String(emp._id) }));

        // the website: a visitor through the employee's link gets their number; others get nothing
        const ref = await e('GET', '/api/v2/me/referral');
        const visitor = client();
        await visitor('GET', `/r/${ref.data.code}`, null, { redirect: 'manual' });
        assert.equal(visitor.jar.nibras_ref_on, '1', 'the page can tell a link was used');
        assert.equal((await visitor('GET', '/api/ref/contact')).data.whatsapp, '201001234567');
        assert.equal((await client()('GET', '/api/ref/contact')).data.whatsapp, '', 'no link: the academy number');
        await e('PUT', '/api/v2/me/whatsapp', { whatsapp: '' });
        assert.equal((await visitor('GET', '/api/ref/contact')).data.whatsapp, '', 'no number set: the academy number');

        // mailbox: team leaders and above only, on the academy's domain
        assert.equal((await e('PUT', '/api/v2/me/mailbox', { address: `x${tag}@nibras-ac.com`, password: 'p' })).status, 403);
        assert.equal((await ld('PUT', '/api/v2/me/mailbox', { address: `x${tag}@gmail.com`, password: 'p' })).data.code, 'BAD_ADDRESS');
        assert.equal((await ld('PUT', '/api/v2/me/mailbox', { address: 'info@nibras-ac.com' })).data.code, 'RESERVED', 'the academy addresses are not for staff');
        const con = await ld('PUT', '/api/v2/me/mailbox', { address: box, password: 'Mailbox-pass-1' });
        assert.equal(con.status, 200, JSON.stringify(con.data));
        const stored = await User.findById(leader._id).select('+mailbox.passEnc').lean();
        assert.ok(stored.mailbox.passEnc && !stored.mailbox.passEnc.includes('Mailbox-pass-1'), 'the password is kept encrypted');
        const me = await ld('GET', '/api/v2/me/contact');
        assert.equal(me.data.mailbox.address, box);
        assert.ok(!JSON.stringify(me.data).includes('passEnc'));
        assert.ok(!JSON.stringify((await ld('GET', '/api/auth/me')).data).includes('passEnc'), 'never sent to the browser');
        assert.equal((await o('PUT', '/api/v2/me/mailbox', { address: box, password: 'x' })).data.code, 'TAKEN');

        // emailing a customer: needs the mailbox, the customer's email, and the role
        assert.equal((await e('POST', `/api/v2/customers/${cust._id}/email`, { subject: 's', text: 't' })).status, 403, 'employees do not email');
        assert.equal((await o('POST', `/api/v2/customers/${cust._id}/email`, { subject: 's', text: 't' })).data.code, 'NO_MAILBOX');
        assert.equal((await o('POST', `/api/v2/customers/${noMail._id}/email`, { subject: 's', text: 't' })).data.code, 'NO_EMAIL');
        await ld('PUT', '/api/v2/me/whatsapp', { whatsapp: '+20 111 000 2222' });
        // the owner (sees every file) connects a mailbox and sends
        await o('PUT', '/api/v2/me/mailbox', { address: `o${tag}@nibras-ac.com`, password: 'Owner-pass-1' });
        const before = mail.outbox.length;
        const sent = await o('POST', `/api/v2/customers/${cust._id}/email`, { subject: 'موعد المحاضرة', text: 'أهلاً،\nالمحاضرة بكرة الساعة 7.' });
        assert.equal(sent.status, 200, JSON.stringify(sent.data));
        assert.equal(sent.data.from, `o${tag}@nibras-ac.com`);
        const msg = mail.outbox.slice(before).find((m) => m.kind === 'staff_email');
        assert.ok(msg, 'the email was handed to the mail sender');
        assert.equal(msg.from, `o${tag}@nibras-ac.com`, 'from the sender\'s own mailbox');
        assert.equal(msg.to, `sc-cu-${tag}@test.local`);
        assert.ok(msg.html.includes('مالك التجربة'), 'signed with the sender\'s name');
        const log = await Communication.findOne({ customer: cust._id, kind: 'staff_email' }).lean();
        assert.ok(log && log.channel === 'email' && String(log.by) === String(owner._id) && log.summary.startsWith('موعد المحاضرة'));

        // (9 Dec 2026) an alias of the academy mailbox: no password; it sends under the leader's name and address
        await o('DELETE', '/api/v2/me/mailbox');
        const al = await o('PUT', '/api/v2/me/mailbox', { address: `al${tag}@nibras-ac.com` });
        assert.equal(al.status, 200, JSON.stringify(al.data));
        assert.equal(al.data.mailbox.mode, 'alias');
        assert.equal((await o('GET', '/api/v2/me/contact')).data.mailbox.mode, 'alias');
        const before2 = mail.outbox.length;
        const viaAlias = await o('POST', `/api/v2/customers/${cust._id}/email`, { subject: 'تحويل', text: 'من التحويل' });
        assert.equal(viaAlias.status, 200, JSON.stringify(viaAlias.data));
        assert.equal(mail.outbox.slice(before2).find((m) => m.kind === 'staff_email').from, `al${tag}@nibras-ac.com`);

        // disconnecting removes the password
        await ld('DELETE', '/api/v2/me/mailbox');
        const gone = await User.findById(leader._id).select('+mailbox.passEnc').lean();
        assert.equal(gone.mailbox.address, '');
        assert.equal(gone.mailbox.passEnc, '');
    } finally {
        await Communication.deleteMany({ customer: { $in: [cust._id, noMail._id] } });
        await Customer.deleteMany({ _id: { $in: [cust._id, noMail._id] } });
        await User.updateMany({ email: new RegExp(`sc-.*-${tag}@test.local`) }, { status: 'disabled', 'mailbox.address': '', 'mailbox.passEnc': '' });
        server.close();
        await mongoose.disconnect();
    }
});
