// The whole server on a test database, with people of any position signed in: for integration tests.
//   const { skip, start } = require('../support/app');
//   test('...', { skip }, async (t) => { const a = await start(); try { ... } finally { await a.stop(); } });

const fs = require('fs');
const path = require('path');

const TEST_URI = process.env.TEST_MONGO_URI || '';
const liveUri = () => {
    try { return (fs.readFileSync(path.join(__dirname, '..', '..', '.env'), 'utf8').match(/^MONGO_URI=(.+)$/m) || [])[1]?.trim(); } catch { return ''; }
};
const skip = !TEST_URI ? 'TEST_MONGO_URI is not set' : TEST_URI === liveUri() ? 'TEST_MONGO_URI is the live database: refusing to run' : false;

async function start() {
    process.env.MONGO_URI = TEST_URI;
    process.env.JWT_SECRET = 'integration-' + Math.random();
    for (const k of ['EMAIL_USER', 'EMAIL_PASS', 'ADMIN_EMAIL', 'ADMIN_PASSWORD']) process.env[k] = '';
    process.env.MAIL_CAPTURE = '1';
    const mongoose = require('mongoose');
    const bcrypt = require('bcryptjs');
    const app = require('../../server.js');
    const model = (name) => require(`../../models/${name}`);
    const User = model('User'), Customer = model('Customer');
    await require('../../config/db')();
    await model('RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const password = 'Test-password-123';
    const hash = await bcrypt.hash(password, 10);
    let n = 0;

    const client = () => {
        const jar = {};
        return async (method, url, body) => {
            const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') }, body: body ? JSON.stringify(body) : undefined });
            for (const c of res.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); if (v === '') delete jar[k]; else jar[k] = v; }
            return { status: res.status, data: await res.json().catch(() => null) };
        };
    };
    return {
        base, tag, model, password, mail: require('../../lib/mail'),
        // a sign-in account: user('team_leader', 'Mona')
        user: (role, name, extra = {}) => User.create({ name, email: `${name.toLowerCase().replace(/\W/g, '')}-${tag}@test.local`, password: hash, role, ...extra }),
        // a customer's file: customer('أحمد', { owner, contact: { phone } })
        customer: (nameAr, { contact = {}, ...extra } = {}) => {
            n += 1;
            return Customer.create({ customerNo: `NB-9${String(Date.now()).slice(-7)}${n}`, internalId: `t-${tag}-${n}`, nameAr, contact: { ...contact, phoneNorm: require('../../lib/customerData').normalizePhone(contact.phone) }, ...extra });
        },
        client,
        login: async (email, pw = password) => {
            const c = client();
            const r = await c('POST', '/api/auth/login', { email: email.email || email, password: pw });
            return Object.assign(c, { status: r.status });
        },
        stop: async () => { server.close(); await mongoose.disconnect(); }
    };
}

module.exports = { skip, start };
