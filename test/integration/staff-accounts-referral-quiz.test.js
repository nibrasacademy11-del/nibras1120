// (1 Dec 2026) Staff open customers' website accounts with a temporary password they can read
// until the customer chooses their own; every staff member's personal sign-up link makes the
// customer theirs; modules get an optional "test yourself" quiz and lectures a rating; a
// customer's account reaches only its own routes. Needs TEST_MONGO_URI.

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

test('staff accounts, referral links, quizzes and ratings', { skip }, async (t) => {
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
    const ProgramModule = require('../../models/ProgramModule');
    const Lecture = require('../../models/Lecture');
    const LectureAttendance = require('../../models/LectureAttendance');
    const Notification = require('../../models/Notification');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const owner = await User.create({ name: 'Owner', email: `sr-owner-${tag}@test.local`, password: hash, role: 'super_admin' });
    const marketer = await User.create({ name: 'مسوق التجربة', email: `sr-mk-${tag}@test.local`, password: hash, role: 'employee' });
    const other = await User.create({ name: 'Other', email: `sr-other-${tag}@test.local`, password: hash, role: 'employee' });
    const mine = await Customer.create({ customerNo: `NB-8${String(Date.now()).slice(-8)}`, internalId: `sr-a-${tag}`, nameAr: 'عميل المسوق', owner: marketer._id, status: 'lead', contact: { email: `sr-cu-${tag}@test.local` } });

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
            return { status: res.status, data, location: res.headers.get('location') };
        };
        c.jar = jar;
        return c;
    };
    const login = async (email, password = pw) => {
        const c = client();
        const r = await c('POST', '/api/auth/login', { email, password });
        return { c, status: r.status, data: r.data };
    };

    try {
        const o = (await login(owner.email)).c;
        const mk = (await login(marketer.email)).c;
        const ot = (await login(other.email)).c;
        let temp;
        let customerUser;

        await t.test('the marketer opens the website account of their customer and reads the password', async () => {
            const before = await mk('GET', `/api/v2/customers/${mine._id}/account`);
            assert.equal(before.status, 200, JSON.stringify(before.data));
            assert.equal(before.data.account, null);
            assert.equal(before.data.canCreate, true);
            assert.equal((await ot('POST', `/api/v2/customers/${mine._id}/account`, {})).status, 404, 'not their customer');
            assert.equal((await mk('POST', `/api/v2/customers/${mine._id}/account`, { password: 'short' })).data.code, 'WEAK_PASSWORD');
            const r = await mk('POST', `/api/v2/customers/${mine._id}/account`, { password: 'Nibras-2026x' });
            assert.equal(r.status, 201, JSON.stringify(r.data));
            temp = r.data.password;
            assert.equal(temp, 'Nibras-2026x');
            assert.equal((await mk('POST', `/api/v2/customers/${mine._id}/account`, {})).data.code, 'HAS_ACCOUNT');
            const after = await mk('GET', `/api/v2/customers/${mine._id}/account`);
            assert.equal(after.data.account.tempPassword, temp, 'shown until the customer chooses their own');
            assert.equal(after.data.account.tempPasswordEnc, undefined, 'never the encrypted value');
            customerUser = await User.findOne({ email: mine.contact.email });
            assert.equal(customerUser.mustChangePassword, true);
            assert.equal(String((await Customer.findById(mine._id)).user), String(customerUser._id));
        });

        await t.test('the customer signs in, must choose a password, and then nobody sees it', async () => {
            const { c, status } = await login(mine.contact.email, temp);
            assert.equal(status, 200);
            assert.equal((await c('GET', '/api/v2/my/enrollments')).data.code, 'PASSWORD_CHANGE_REQUIRED');
            assert.equal((await c('POST', '/api/v2/me/password', { currentPassword: temp, newPassword: 'My-own-pass-99' })).status, 200);
            const view = await mk('GET', `/api/v2/customers/${mine._id}/account`);
            assert.equal(view.data.account.tempPassword, '');
            const list = await o('GET', `/api/v2/customer-accounts?q=${encodeURIComponent(mine.contact.email)}`);
            assert.equal(list.data.items[0].tempPassword, '');
            // a new temporary one shows again
            const reset = await mk('POST', `/api/v2/customer-accounts/${customerUser._id}/reset-password`);
            assert.equal(reset.status, 200, JSON.stringify(reset.data));
            assert.equal((await o('GET', `/api/v2/customer-accounts?q=${encodeURIComponent(mine.contact.email)}`)).data.items[0].tempPassword, reset.data.password);
        });

        await t.test('a customer reaches only their own routes', async () => {
            const cur = (await o('GET', `/api/v2/customer-accounts?q=${encodeURIComponent(mine.contact.email)}`)).data.items[0].tempPassword;
            const first = await login(mine.contact.email, cur);
            assert.equal((await first.c('POST', '/api/v2/me/password', { currentPassword: cur, newPassword: 'Learner-pass-55' })).status, 200);
            const { c } = await login(mine.contact.email, 'Learner-pass-55');
            assert.equal((await c('GET', '/api/v2/my/enrollments')).status, 200);
            for (const url of ['/api/v2/groups', '/api/v2/programs', '/api/v2/customers', '/api/v2/reports']) {
                assert.equal((await c('GET', url)).status, 403, url);
            }
        });

        await t.test('the personal link: a sign-up through it becomes the marketer\'s customer, with a notification', async () => {
            const ref = await mk('GET', '/api/v2/me/referral');
            assert.equal(ref.status, 200, JSON.stringify(ref.data));
            assert.match(ref.data.url, /\/r\/[a-z0-9]{7}$/);
            assert.equal((await mk('GET', '/api/v2/me/referral')).data.code, ref.data.code, 'the same code every time');
            const visitor = client();
            const land = await visitor('GET', `/r/${ref.data.code}?to=${encodeURIComponent('//evil.example')}`, null, { redirect: 'manual' });
            assert.equal(land.status, 302);
            assert.equal(land.location, '/', 'never another address');
            assert.equal(visitor.jar.nibras_ref, ref.data.code);
            assert.equal(ref.data.registerUrl, undefined); // not offered to the staff any more; links sent before still open
            assert.equal((await client()('GET', `/r/${ref.data.code}/register`, null, { redirect: 'manual' })).location, '/pages/ar/register.html');
            const email = `sr-new-${tag}@test.local`;
            const reg = await visitor('POST', '/api/auth/register', { nameAr: 'عميل اللينك', email, phone: '01099887766', password: 'Visitor-pass-1' });
            assert.equal(reg.status, 201, JSON.stringify(reg.data));
            const file = await Customer.findOne({ 'contact.email': email });
            assert.equal(String(file.owner), String(marketer._id));
            assert.equal(String(file.referredBy), String(marketer._id));
            assert.equal(file.source, 'referral');
            assert.ok(await Notification.exists({ user: marketer._id, link: `/customers/${file._id}` }));
            const again = await mk('GET', '/api/v2/me/referral');
            assert.equal(again.data.total, 1);
            // a bad code leaves no cookie
            const stranger = client();
            await stranger('GET', '/r/nope-x', null, { redirect: 'manual' });
            assert.equal(stranger.jar.nibras_ref, undefined);
        });

        await t.test('a module quiz: staff write it, the customer takes it without seeing the answers first', async () => {
            const program = await Course.create({ titleAr: `برنامج الاختبار ${tag}`, titleEn: 'Quiz program', slug: `sr-q-${tag}`, type: 'master', specialty: 'test', price: 0 });
            assert.equal((await o('POST', `/api/v2/programs/${program._id}/modules`, { titleAr: 'محور الاختبار' })).status, 201);
            const mod = await ProgramModule.findOne({ program: program._id });
            const bad = await o('PUT', `/api/v2/modules/${mod._id}/quiz`, { questions: [{ q: 'سؤال', options: ['أ'], answer: 0 }] });
            assert.equal(bad.data.code, 'INVALID_QUIZ');
            assert.equal((await mk('PUT', `/api/v2/modules/${mod._id}/quiz`, { questions: [] })).status, 403, 'employees do not write quizzes');
            const saved = await o('PUT', `/api/v2/modules/${mod._id}/quiz`, { questions: [{ q: '2 + 2؟', options: ['3', '4'], answer: 1 }, { q: 'عاصمة مصر؟', options: ['القاهرة', 'الجيزة', 'أسوان'], answer: 0 }] });
            assert.equal(saved.status, 200, JSON.stringify(saved.data));

            const learnerFile = await Customer.findById(mine._id);
            const enr = await o('POST', '/api/v2/enrollments', { customer: String(learnerFile._id), program: String(program._id) });
            assert.equal(enr.status, 201, JSON.stringify(enr.data));
            const { c } = await login(mine.contact.email, 'Learner-pass-55');
            const q = await c('GET', `/api/v2/my/modules/${mod._id}/quiz`);
            assert.equal(q.status, 200, JSON.stringify(q.data));
            assert.equal(q.data.questions.length, 2);
            assert.ok(q.data.questions.every((x) => x.answer === undefined), 'no answers before sending');
            const take = await c('POST', `/api/v2/my/modules/${mod._id}/quiz`, { answers: [1, 2] });
            assert.equal(take.status, 200);
            assert.equal(take.data.correct, 1);
            assert.equal(take.data.percent, 50);
            const lectures = await c('GET', '/api/v2/my/lectures');
            const m = lectures.data.programs.find((p) => String(p.program) === String(program._id)).modules[0];
            assert.deepEqual(m.quiz, { questions: 2, best: 50, tries: 1 });
            // another customer who is not enrolled cannot open it
            assert.equal((await mk('GET', `/api/v2/my/modules/${mod._id}/quiz`)).status, 404);

            // the lecture rating: only after attending
            const lec = await Lecture.create({ program: program._id, module: mod._id, titleAr: 'محاضرة التقييم', startsAt: new Date(Date.now() - 3 * 3600e3), durationMin: 60 });
            assert.equal((await c('POST', `/api/v2/my/lectures/${lec._id}/rating`, { score: 4 })).data.code, 'NOT_ATTENDED');
            await LectureAttendance.create({ lecture: lec._id, program: program._id, customer: learnerFile._id, enteredAt: new Date(), enteredVia: 'live' });
            assert.equal((await c('POST', `/api/v2/my/lectures/${lec._id}/rating`, { score: 9 })).data.code, 'INVALID_SCORE');
            const rate = await c('POST', `/api/v2/my/lectures/${lec._id}/rating`, { score: 4, comment: 'شرح ممتاز' });
            assert.equal(rate.status, 200, JSON.stringify(rate.data));
            assert.equal(rate.data.rating.percent, 80);
            await c('POST', `/api/v2/my/lectures/${lec._id}/rating`, { score: 5, comment: 'أحسن' });
            const all = await o('GET', `/api/v2/lectures/${lec._id}/ratings`);
            assert.equal(all.data.count, 1, 'rating again replaces it');
            assert.equal(all.data.percent, 100);
            assert.equal(all.data.items[0].comment, 'أحسن');
            assert.equal((await mk('GET', `/api/v2/lectures/${lec._id}/ratings`)).status, 403, 'employees do not read the ratings');
            const prog = await o('GET', `/api/v2/programs/${program._id}/ratings`);
            assert.equal(prog.data.items[0].percent, 100);
        });
    } finally {
        await User.updateMany({ email: new RegExp(`sr-.*-${tag}@test.local`) }, { status: 'disabled' });
        server.close();
        await mongoose.disconnect();
    }
});
