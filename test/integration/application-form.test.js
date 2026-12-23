// (23 Dec 2026) The registration form: the general one opens an unassigned file with everything that
// was written; an employee's own form makes the customer theirs, with or without the cookie; a file
// that exists is completed, never changed; checkout keeps the way to pay. Needs TEST_MONGO_URI.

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

test('registration form', { skip }, async (t) => {
    Object.assign(process.env, { MONGO_URI: TEST_URI, JWT_SECRET: `integration-${Math.random()}`, EMAIL_USER: '', EMAIL_PASS: '', ADMIN_EMAIL: '', ADMIN_PASSWORD: '', MAIL_CAPTURE: '1' });
    const mongoose = require('mongoose');
    const app = require('../../server.js');
    const User = require('../../models/User');
    const Customer = require('../../models/Customer');
    const Course = require('../../models/Course');
    const Inquiry = require('../../models/Inquiry');
    const Notification = require('../../models/Notification');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const n = String(Date.now()).slice(-7);
    let course, employee, other;

    const send = async (url, body, cookie = '') => {
        const r = await fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(body) });
        return { status: r.status, data: await r.json() };
    };
    const form = (over = {}) => ({
        nameAr: 'سارة خالد محمد العتيبي', nameEn: 'sara khaled mohammed alotaibi', email: `sara-${tag}@test.local`, phone: `+9665${n}1`,
        courseId: String(course._id), nationality: 'السعودية', job: 'محاسبة', address: 'الرياض RRRD2929', ...over
    });
    const fileOf = (phone) => Customer.findOne({ 'contact.phoneNorm': require('../../lib/customerData').normalizePhone(phone) }).lean();

    try {
        course = await Course.create({ titleAr: `الماجستير المهني في التجربة ${tag}`, slug: `app-${tag}`, type: 'master', specialty: 'business', price: 1200, currency: 'US$', status: 'available' });
        employee = await User.create({ name: 'موظف الاستمارة', email: `af-${tag}@test.local`, password: 'x', role: 'employee', refCode: `f${n}` });
        other = await User.create({ name: 'موظف تاني', email: `af2-${tag}@test.local`, password: 'x', role: 'employee', refCode: `g${n}` });

        await t.test('the general form opens a file with every detail and no owner', async () => {
            const r = await send('/api/inquiries/application', form());
            assert.equal(r.status, 201);
            assert.equal(r.data.message, 'تم تلقي طلبك، وسيتم التواصل معك في أقرب وقت من خدمة العملاء.');
            assert.deepEqual(Object.keys(r.data), ['message']);
            const c = await fileOf(form().phone);
            assert.equal(c.owner, null);
            assert.equal(c.status, 'interested');
            assert.deepEqual([c.nameAr, c.nameEn, c.identity.nationality, c.contact.job, c.contact.address, c.contact.email, c.sourceDetail],
                ['سارة خالد محمد العتيبي', 'Sara Khaled Mohammed Alotaibi', 'السعودية', 'محاسبة', 'الرياض RRRD2929', `sara-${tag}@test.local`, 'application_form']);
            // the job reaches the portal's customer page
            const { serializeCustomer } = require('../../lib/customerAccess');
            assert.equal(serializeCustomer(c, { sections: { contact: true } }).contact.job, 'محاسبة');
            const i = await Inquiry.findOne({ customer: c._id }).lean();
            assert.equal(i.inquiryType, 'استمارة تسجيل');
            assert.equal(i.programOrService, course.titleAr);
        });

        await t.test('an employee\'s form makes the customer theirs, with no cookie, and they are told', async () => {
            const land = await fetch(`${base}/r/${employee.refCode}/form`, { redirect: 'manual' });
            assert.equal(land.headers.get('location'), `/pages/ar/application.html?ref=${employee.refCode}`);
            const phone = `+9665${n}2`;
            const r = await send('/api/inquiries/application', form({ phone, email: `b-${tag}@test.local`, ref: employee.refCode }));
            assert.equal(r.status, 201);
            const c = await fileOf(phone);
            assert.equal(String(c.owner), String(employee._id));
            assert.equal(String(c.referredBy), String(employee._id));
            assert.ok(await Notification.findOne({ user: employee._id, type: 'customer_assigned' }));
            // the same through the cookie only
            const phone2 = `+9665${n}3`;
            await send('/api/inquiries/application', form({ phone: phone2, email: `c-${tag}@test.local` }), `nibras_ref=${employee.refCode}`);
            assert.equal(String((await fileOf(phone2)).owner), String(employee._id));
            // the form's own address wins over an older cookie of someone else
            const phone3 = `+9665${n}4`;
            await send('/api/inquiries/application', form({ phone: phone3, email: `d-${tag}@test.local`, ref: other.refCode }), `nibras_ref=${employee.refCode}`);
            assert.equal(String((await fileOf(phone3)).owner), String(other._id));
        });

        await t.test('an unknown or stopped employee\'s link still opens the general form', async () => {
            const land = await fetch(`${base}/r/zzzz9999/form`, { redirect: 'manual' });
            assert.equal(land.headers.get('location'), '/pages/ar/application.html');
            assert.notEqual((await fetch(`${base}/r/${employee.refCode}/constructor`, { redirect: 'manual' })).headers.get('location'), 'undefined');
        });

        await t.test('a file that exists is completed, not changed, and stays with its employee', async () => {
            const phone = `+9665${n}5`;
            await Customer.create({ customerNo: `NB-7${n}`, internalId: `af-${tag}`, nameAr: 'اسم مكتوب من قبل', owner: other._id, status: 'lead', contact: { phone, phoneNorm: require('../../lib/customerData').normalizePhone(phone), job: 'مدير' } });
            await send('/api/inquiries/application', form({ phone, email: `e-${tag}@test.local`, ref: employee.refCode }));
            const c = await fileOf(phone);
            assert.deepEqual([c.nameAr, c.contact.job, c.nameEn, c.identity.nationality, c.status, String(c.owner)],
                ['اسم مكتوب من قبل', 'مدير', 'Sara Khaled Mohammed Alotaibi', 'السعودية', 'interested', String(other._id)]);
            // the same email with another mobile adds the message only
            await send('/api/inquiries/application', form({ phone: `+9665${n}6`, email: `e-${tag}@test.local`, address: 'عنوان تاني' }));
            assert.equal((await fileOf(phone)).contact.address, 'الرياض RRRD2929');
        });

        await t.test('what is missing or wrong is refused, by field; robots get nothing saved', async () => {
            await require('../../models/RateHit').deleteMany({});
            for (const [over, field] of [[{ nameAr: 'Sara Ali Omar' }, 'nameAr'], [{ nameEn: 'سارة خالد محمد' }, 'nameEn'], [{ nameAr: 'سارة خالد' }, 'nameAr'], [{ email: 'x@' }, 'email'], [{ phone: '12' }, 'phone'], [{ job: '' }, 'job'], [{ address: ' ' }, 'address'], [{ nationality: '' }, 'nationality'], [{ courseId: '' }, 'courseId'], [{ courseId: { $ne: null } }, 'courseId']]) {
                const r = await send('/api/inquiries/application', form(over));
                assert.equal(r.status, 400, field);
                assert.equal(r.data.field, field);
            }
            const before = await Inquiry.countDocuments();
            assert.equal((await send('/api/inquiries/application', form({ website: 'http://spam.example' }))).status, 201);
            assert.equal(await Inquiry.countDocuments(), before);
            assert.equal((await send('/api/inquiries/application', form({ courseId: 'undecided', phone: `+9665${n}7`, email: `u-${tag}@test.local` }))).status, 201);
        });

        await t.test('checkout keeps how the customer pays', async () => {
            const order = { name: 'عميل البنك', phone: `+9665${n}8`, email: `p-${tag}@test.local`, country: 'السعودية', courseIds: [String(course._id)] };
            const r = await send('/api/inquiries/enrollment', { ...order, paymentMethod: 'bank' });
            assert.equal(r.status, 201);
            assert.match(r.data.whatsappText, /تحويل بنكي/);
            assert.equal((await Inquiry.findOne({ email: order.email }).lean()).paymentMethod, 'bank');
            assert.doesNotMatch((await send('/api/inquiries/enrollment', { ...order, paymentMethod: 'free' })).data.whatsappText, /تحويل/);
        });

        await t.test('a course with two certificates: the server prices the one chosen', async () => {
            const two = await Course.create({ titleAr: `دورة بشهادتين ${tag}`, titleEn: 'Two certificates', slug: `two-${tag}`, type: 'course', specialty: 'business', price: 1200, pdfPrice: 800, discountPercent: 10, currency: 'SAR', status: 'available' });
            const order = { name: 'عميل الدورة', phone: `+9665${n}9`, email: `t-${tag}@test.local`, country: 'السعودية', courseIds: [String(two._id), String(course._id)] };
            const full = await send('/api/inquiries/enrollment', order);
            assert.equal(full.data.totals.find((x) => x.currency === 'SAR').amount, 1080);
            assert.match(full.data.whatsappText, /الشهادة توصيل للمنزل/);
            // the PDF price for the course; a program with one price keeps it even when asked for as PDF
            const pdf = await send('/api/inquiries/enrollment', { ...order, pdfIds: [String(two._id), String(course._id)] });
            assert.equal(pdf.data.totals.find((x) => x.currency === 'SAR').amount, 720);
            assert.equal(pdf.data.totals.find((x) => x.currency === 'USD').amount, 1200);
            const saved = await Inquiry.findOne({ email: order.email, 'items.certificate': 'pdf' }).lean();
            assert.deepEqual(saved.items.map((i) => i.certificate).sort(), ['', 'pdf']);
            assert.match(saved.message, /شهادة PDF فقط/);
        });
    } finally {
        server.close();
        await mongoose.disconnect();
    }
});
