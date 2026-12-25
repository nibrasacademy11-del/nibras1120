// (5 Dec 2026) The owner corrects or deletes a certificate after issuing it (including the modules
// of a transcript); the website's articles (written in the portal, starred ones first, drafts
// hidden, a page at /articles/<name>); a program's page shows its modules and its open groups from
// the management system. Needs TEST_MONGO_URI.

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

test('certificate corrections, articles and program plans', { skip }, async (t) => {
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
    const Course = require('../../models/Course');
    const ProgramModule = require('../../models/ProgramModule');
    const Cohort = require('../../models/Cohort');
    const Certificate = require('../../models/Certificate');
    const AuditLog = require('../../models/AuditLog');
    await require('../../config/db')();
    await require('../../models/RateHit').deleteMany({});

    const server = app.listen(0);
    const base = `http://127.0.0.1:${server.address().port}`;
    const tag = Date.now().toString(36);
    const pw = 'Test-password-123';
    const hash = await bcrypt.hash(pw, 10);
    const owner = await User.create({ name: 'Owner', email: `ca-owner-${tag}@test.local`, password: hash, role: 'super_admin' });
    const employee = await User.create({ name: 'Employee', email: `ca-emp-${tag}@test.local`, password: hash, role: 'employee' });

    const client = () => {
        const jar = {};
        return async (method, url, body) => {
            const res = await fetch(base + url, { method, redirect: 'manual', headers: { 'Content-Type': 'application/json', Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ') }, body: body ? JSON.stringify(body) : undefined });
            for (const ck of res.headers.getSetCookie()) {
                const [pair] = ck.split(';');
                const [k, v] = pair.split('=');
                if (v === '') delete jar[k];
                else jar[k] = v;
            }
            const text = await res.text();
            let data = null;
            try { data = JSON.parse(text); } catch { data = text; }
            return { status: res.status, data, location: res.headers.get('location') };
        };
    };
    const login = async (email) => {
        const c = client();
        const r = await c('POST', '/api/auth/login', { email, password: pw });
        assert.equal(r.status, 200, JSON.stringify(r.data));
        return c;
    };

    try {
        const o = await login(owner.email);
        const e = await login(employee.email);
        const anon = client();

        await t.test('a certificate is corrected and deleted by the owner only', async () => {
            const made = await o('POST', '/api/v2/certificates/manual', {
                docType: 'degree', gender: 'female', name: 'سارة اختبار', nameEn: 'Sara Test', program: 'ماجستير الإدارة', programEn: 'Master of Management',
                specialization: 'Management', degree: 'Master', admittedYear: '2025', conferredYear: '2026', date: '2026-12-01',
                rows: [{ module: 'Strategy', percentage: 90, grade: '' }], numberMode: 'manual', number: `CA-${tag}`.toUpperCase().slice(0, 30)
            });
            assert.equal(made.status, 201, JSON.stringify(made.data));
            const id = made.data.item._id;
            const num = made.data.item.cert_num;
            assert.equal((await e('PUT', `/api/v2/certificates/${id}`, { nameEn: 'X' })).status, 403);

            const ed = await o('PUT', `/api/v2/certificates/${id}`, {
                nameEn: 'Sara Ahmed', reason: 'English name',
                rows: [{ module: 'Strategy', percentage: 90, grade: '' }, { module: 'Finance', percentage: 72, grade: '' }]
            });
            assert.equal(ed.status, 200, JSON.stringify(ed.data));
            assert.equal(ed.data.item.nameEn, 'Sara Ahmed');
            assert.equal(ed.data.item.cert_num, num, 'same number');
            assert.deepEqual(ed.data.item.design.transcript.rows.map((r) => r.module), ['Strategy', 'Finance'], 'a module was added');
            assert.equal(ed.data.item.design.transcript.rows[1].grade, 'C', 'the grade comes from the percentage');
            assert.equal(ed.data.item.edits.length, 1);
            assert.ok(await AuditLog.exists({ action: 'certificate.corrected', resourceId: id }));
            // the public check shows the corrected name
            const pub = await anon('GET', `/api/certificates/${encodeURIComponent(num)}`);
            assert.equal(pub.status, 200);
            assert.match(JSON.stringify(pub.data), /Sara Ahmed|سارة اختبار/);
            // nothing changed: nothing recorded
            const same = await o('PUT', `/api/v2/certificates/${id}`, { nameEn: 'Sara Ahmed' });
            assert.equal(same.data.changed, false);

            // a new number (MT-L... style): the old number no longer finds anything
            const newNum = `MT-L${tag}`.toUpperCase().slice(0, 30);
            const rn = await o('PUT', `/api/v2/certificates/${id}`, { number: newNum, reason: 'number format' });
            assert.equal(rn.status, 200, JSON.stringify(rn.data));
            assert.equal(rn.data.item.cert_num, newNum);
            assert.equal((await anon('GET', `/api/certificates/${encodeURIComponent(num)}`)).status, 404);
            const byNew = await anon('GET', `/api/certificates/${encodeURIComponent(newNum)}`);
            assert.equal(byNew.data.certificate.cert_num, newNum);
            const back = await o('PUT', `/api/v2/certificates/${id}`, { number: num, reason: 'back' });
            assert.equal(back.data.item.cert_num, num);

            // a deletion without the owner's path is still refused by the model
            await assert.rejects(Certificate.deleteOne({ _id: id }), /cannot be deleted/);
            assert.equal((await e('DELETE', `/api/v2/certificates/${id}`, {})).status, 403);
            const del = await o('DELETE', `/api/v2/certificates/${id}`, { reason: 'test' });
            assert.equal(del.status, 200);
            assert.equal(await Certificate.exists({ _id: id }), null);
            const log = await AuditLog.findOne({ action: 'certificate.deleted', resourceId: id }).lean();
            assert.equal(log.meta.copy.cert_num, num, 'a copy is kept in the audit log');
            assert.equal((await anon('GET', `/api/certificates/${encodeURIComponent(num)}`)).status, 404);
        });

        await t.test('articles: written in the portal, starred first, drafts hidden', async () => {
            assert.equal((await e('GET', '/api/v2/website/articles')).status, 403, 'employees do not write articles');
            const a1 = await o('POST', '/api/v2/website/articles', { titleAr: `مقال عادي ${tag}`, bodyAr: 'نص', status: 'published', publishedAt: '2026-12-04' });
            const a2 = await o('POST', '/api/v2/website/articles', { titleAr: `مقال مميز ${tag}`, titleEn: `Starred ${tag}`, bodyAr: '## عنوان\n\nفقرة <b>عريضة</b>\n\n- بند', status: 'published', featured: true, publishedAt: '2026-01-01' });
            const a3 = await o('POST', '/api/v2/website/articles', { titleAr: `مسودة ${tag}`, status: 'draft' });
            for (const r of [a1, a2, a3]) assert.equal(r.status, 201, JSON.stringify(r.data));
            assert.equal(a2.data.item.slug, `starred-${tag}`, 'the link name comes from the English title');
            const dupe = await o('POST', '/api/v2/website/articles', { titleAr: 'نسخة', slug: `starred-${tag}`, status: 'draft' });
            assert.equal(dupe.data.item.slug, `starred-${tag}-2`, 'link names never clash');

            const list = await anon('GET', '/api/articles?limit=60');
            const mine = list.data.items.filter((x) => x.titleAr.includes(tag));
            assert.deepEqual(mine.map((x) => x.titleAr), [`مقال مميز ${tag}`, `مقال عادي ${tag}`], 'the starred one first; drafts not shown');
            assert.equal(list.data.items.some((x) => 'bodyAr' in x), false, 'the list has no bodies');

            const page = await anon('GET', `/articles/starred-${tag}`);
            assert.equal(page.status, 200);
            assert.match(page.data, /<h2>عنوان<\/h2>/);
            assert.match(page.data, /&lt;b&gt;عريضة&lt;\/b&gt;/, 'written HTML is shown as text');
            assert.match(page.data, /"@type":"Article"/);
            assert.equal((await anon('GET', `/articles/${encodeURIComponent(a3.data.item.slug)}`)).status, 404, 'a draft has no page');

            // unstar the first, publish the draft: it takes today's date
            await o('PUT', `/api/v2/website/articles/${a2.data.item._id}`, { featured: false });
            const pubd = await o('PUT', `/api/v2/website/articles/${a3.data.item._id}`, { status: 'published' });
            assert.ok(pubd.data.item.publishedAt);
            const again = (await anon('GET', '/api/articles?limit=60')).data.items.filter((x) => x.titleAr.includes(tag)).map((x) => x.titleAr);
            assert.deepEqual(again, [`مسودة ${tag}`, `مقال عادي ${tag}`, `مقال مميز ${tag}`], 'newest first once nothing is starred');

            const sitemap = await anon('GET', '/sitemap.xml');
            assert.match(sitemap.data, new RegExp(`/articles/starred-${tag}`));
            for (const a of [a1, a2, a3, dupe]) assert.equal((await o('DELETE', `/api/v2/website/articles/${a.data.item._id}`)).status, 200);
            assert.equal((await anon('GET', `/articles/starred-${tag}`)).status, 404);
        });

        await t.test("a program's page shows its modules and open groups", async () => {
            const program = await Course.create({ titleAr: `برنامج ${tag}`, slug: `plan-${tag}`, type: 'diploma', specialty: 'إدارة الأعمال', price: 100, duration: '4 شهور', durationEn: '4 months' });
            await ProgramModule.create({ program: program._id, order: 1, titleAr: 'المحور الأول', titleEn: 'First module', hours: 12 });
            await ProgramModule.create({ program: program._id, order: 2, titleAr: 'محور متوقف', hours: 5, active: false });
            const soon = new Date(Date.now() + 20 * 864e5);
            await Cohort.create({ program: program._id, nameAr: 'مجموعة قادمة', startDate: soon, schedule: 'السبت 8 مساءً', capacity: 20, status: 'open' });
            await Cohort.create({ program: program._id, nameAr: 'مجموعة خلصت', startDate: new Date('2025-01-01'), status: 'finished' });
            const r = await anon('GET', `/api/courses/plan-${tag}`);
            assert.equal(r.status, 200);
            assert.deepEqual(r.data.modules.map((m) => [m.titleAr, m.hours]), [['المحور الأول', 12]]);
            assert.deepEqual(r.data.groups.map((g) => [g.nameAr, g.schedule, g.seatsLeft]), [['مجموعة قادمة', 'السبت 8 مساءً', 20]]);
            assert.equal(JSON.stringify(r.data.groups).includes('notes'), false);
            const html = await anon('GET', `/programs/plan-${tag}`);
            assert.match(html.data, /المحور الأول/);
            const en = await anon('GET', `/en/programs/plan-${tag}`);
            assert.match(en.data, /id="progDuration">4 months</);
        });

        await t.test('an order shows each program in its own currency, never adding currencies together', async () => {
            const sar = await Course.create({ titleAr: `برنامج ريال ${tag}`, slug: `sar-${tag}`, type: 'diploma', specialty: 'إدارة الأعمال', price: 1500, currency: 'SAR' });
            const egp = await Course.create({ titleAr: `برنامج جنيه ${tag}`, slug: `egp-${tag}`, type: 'diploma', specialty: 'إدارة الأعمال', price: 3500, currency: 'EGP' });
            const usd = await Course.create({ titleAr: `برنامج دولار ${tag}`, slug: `usd-${tag}`, type: 'diploma', specialty: 'إدارة الأعمال', price: 200, discountPercent: 10, currency: 'US$' });
            const contact = { name: 'عميل العملات', phone: '+966500000001', email: `cur-${tag}@test.local`, country: 'SA' };
            const one = await anon('POST', '/api/inquiries/enrollment', { ...contact, courseIds: [String(sar._id)] });
            assert.equal(one.status, 201, JSON.stringify(one.data));
            assert.equal(one.data.total, 1500);
            assert.match(one.data.whatsappText, /1500\.00 SAR\*/);
            const mixed = await anon('POST', '/api/inquiries/enrollment', { ...contact, courseIds: [String(sar._id), String(egp._id), String(usd._id)] });
            assert.equal(mixed.status, 201, JSON.stringify(mixed.data));
            assert.equal(mixed.data.total, 0, 'no single total across currencies');
            assert.deepEqual(mixed.data.totals.map((x) => [x.currency, x.amount]).sort(), [['EGP', 3500], ['SAR', 1500], ['USD', 180]]);
            assert.match(mixed.data.whatsappText, /\*الإجمالي الكلي: [0-9.]+ [A-Z$]+ \+ [0-9.]+ [A-Z$]+ \+ [0-9.]+ [A-Z$]+\*/, 'one total per currency');
            assert.match(mixed.data.whatsappText, /180\.00 US\$/);
            const page = await anon('GET', `/programs/sar-${tag}`);
            assert.match(page.data, /"priceCurrency":"SAR"/);
        });

        await t.test('the starter articles are added once; a deleted one stays deleted', async () => {
            const Article = require('../../models/Article');
            const starter = require('../../lib/starterArticles');
            await starter.plant();
            const slugs = starter.ARTICLES.map((a) => a.slug);
            const have = await Article.find({ slug: { $in: slugs } }).lean();
            assert.equal(have.length, slugs.length);
            assert.ok(have.every((a) => a.status === 'published' && a.bodyAr && a.bodyEn));
            const list = (await anon('GET', '/api/articles?limit=60')).data.items;
            assert.equal(list[0].slug, 'professional-vs-academic-master', 'the starred master article comes first');
            await Article.deleteOne({ slug: 'nibras-faq' });
            assert.equal(await starter.plant(), 0);
            assert.equal(await Article.exists({ slug: 'nibras-faq' }), null, 'not added again');
            const page = await anon('GET', '/articles/professional-vs-academic-master');
            assert.match(page.data, /<h2>الماجستير المهني<\/h2>/);
        });

        await t.test('a merge never leaves enrollments on the archived file', async () => {
            const intake = require('../../modules/crm/intake');
            const Inquiry = require('../../models/Inquiry');
            const mk = async (n) => (await intake.ingestInquiry(await Inquiry.create({ name: `دمج ${n} ${tag}`, phone: `+96655${n}${String(Date.now()).slice(-6)}`, email: `merge-${n}-${tag}@test.local`, message: 'x' }))).customer;
            const lead = await mk(1);
            const account = await mk(2);
            const program = await Course.create({ titleAr: `برنامج دمج ${tag}`, slug: `merge-${tag}`, type: 'diploma', specialty: 'إدارة الأعمال', price: 100 });
            const en = await o('POST', '/api/v2/enrollments', { customer: String(account._id), program: String(program._id) });
            assert.equal(en.status, 201, JSON.stringify(en.data));
            const v = async (id) => (await o('GET', `/api/v2/customers/${id}`)).data.item.__v;
            const wrong = await o('POST', `/api/v2/customers/${lead._id}/merge`, { sourceId: String(account._id), reason: 'same person', __v: await v(lead._id) });
            assert.equal(wrong.status, 409);
            assert.equal(wrong.data.code, 'MERGE_OTHER_WAY');
            const right = await o('POST', `/api/v2/customers/${account._id}/merge`, { sourceId: String(lead._id), reason: 'same person', __v: await v(account._id) });
            assert.equal(right.status, 200, JSON.stringify(right.data));
        });
    } finally {
        await User.updateMany({ email: new RegExp(`ca-.*-${tag}@test.local`) }, { status: 'disabled' });
        server.close();
        await mongoose.disconnect();
    }
});
