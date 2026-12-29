// The general manager and the chairman delete a customer for good, or only their website account
// (29 Dec 2026).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { skip, start } = require('../support/app');

test('deleting a customer', { skip }, async (t) => {
    const a = await start();
    try {
        const F = require('../../models/finance');
        const storage = require('../../lib/storage');
        const Customer = a.model('Customer'), User = a.model('User'), Notification = a.model('Notification');
        const owner = await a.user('super_admin', 'Owner'), gm = await a.user('assistant', 'Gm'), mona = await a.user('employee', 'Mona');
        const others = { leader: await a.user('team_leader', 'Leader'), service: await a.user('customer_service', 'Service'), manager: await a.user('team_manager', 'Manager') };
        const as = { owner: await a.login(owner), gm: await a.login(gm), mona: await a.login(mona) };
        const account = await F.FinanceAccount.create({ code: `C-${a.tag}`, nameAr: 'خزنة', type: 'cash', currency: 'SAR' });

        const user = await a.user('customer', 'Sara', { phone: '0551112233', emailVerifiedAt: new Date() });
        const file = await a.customer('سارة أحمد', { owner: mona._id, user: user._id, status: 'customer', contact: { phone: '0551112233', email: user.email } });
        const old = await a.customer('سارة القديمة', { status: 'merged', mergedInto: file._id, archived: true, contact: { phone: '0559998877' } });
        const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
        const id = await storage.put(png);
        await a.model('CustomerDocument').create({ customer: file._id, title: 'هوية', createdBy: mona._id, versions: [{ version: 1, storageKey: id.key, filename: 'id.png', mimetype: 'image/png', size: 48, uploadedBy: mona._id }] });
        await a.model('CustomerNote').create({ customer: file._id, body: 'رقمها الخاص', author: mona._id });
        const order = await a.model('Inquiry').create({ name: 'سارة أحمد', phone: '0551112233', email: user.email, message: 'أريد التسجيل', customer: file._id, application: { nameEn: 'Sara Ahmed' } });
        await require('../../modules/crm/orders').announce(order._id);
        const program = await a.model('Course').create({ titleAr: 'إدارة', titleEn: 'Management', slug: `del-${a.tag}`, type: 'course', specialty: 'test', price: 1000, status: 'available' });
        const enrollment = await a.model('Enrollment').create({ enrollmentNo: `E-${a.tag}`, customer: file._id, customerUser: user._id, program: program._id, programTitleAr: 'إدارة', programTitleEn: 'Management', owner: mona._id, enrolledAt: new Date(), status: 'active' });
        const member = await a.model('CohortMember').create({ cohort: program._id, program: program._id, customer: file._id, customerUser: user._id });
        const charge = async (amount) => { const r = await as.owner('POST', '/api/v2/charges', { customer: String(file._id), description: 'رسوم', currency: 'SAR', listAmount: amount }); assert.equal(r.status, 201, JSON.stringify(r.data)); return r.data.item; };
        const half = await charge(1000), none = await charge(300);
        const paid = await as.owner('POST', '/api/v2/payments', { customer: String(file._id), account: String(account._id), method: 'cash', amount: 400, charge: half._id });
        assert.equal(paid.status, 201, JSON.stringify(paid.data));
        const url = `/api/v2/customers/${file._id}`;
        const no = file.customerNo;

        await t.test('nobody below the general manager', async () => {
            for (const u of [mona, ...Object.values(others)]) {
                const c = u === mona ? as.mona : await a.login(u);
                assert.equal((await c('GET', `${url}/deletion`)).status, 403, u.role);
                assert.equal((await c('POST', `${url}/delete`, { confirm: no, reason: 'x' })).status, 403, u.role);
                assert.equal((await c('POST', `/api/v2/customer-accounts/${user._id}/delete`, { confirm: no, reason: 'x' })).status, 403, u.role);
            }
            assert.equal((await Customer.findById(file._id)).nameAr, 'سارة أحمد');
        });
        await t.test('what goes, what stays and what is still owed, before anything is pressed', async () => {
            const r = await as.gm('GET', `${url}/deletion`);
            assert.equal(r.status, 200, JSON.stringify(r.data));
            const d = r.data;
            assert.deepEqual([d.customerNo, d.account.email, d.account.staff], [no, user.email, false]);
            assert.deepEqual(d.goes, { documents: 1, notes: 1, contacts: 0, programs: 1 });
            assert.deepEqual(d.owed, [{ currency: 'SAR', amount: 900 }]);
            assert.deepEqual(d.stays, { receipts: 1, certificates: 0 });
            assert.deepEqual(d.waiting, []);
        });
        await t.test('the number has to be typed, with a reason', async () => {
            assert.equal((await as.gm('POST', `${url}/delete`, { confirm: 'NB-1', reason: 'x' })).data.code, 'CONFIRM');
            assert.equal((await as.gm('POST', `${url}/delete`, { confirm: no })).data.code, 'REASON_REQUIRED');
        });
        await t.test('money that waits for a decision comes first', async () => {
            const slip = await a.model('TransferReceipt').create({ customer: file._id, from: 'profile', name: 'سارة', status: 'waiting', file: { storageKey: 'x', mimetype: 'image/png' } });
            assert.equal((await as.gm('GET', `${url}/deletion`)).data.waiting.length, 1);
            assert.equal((await as.gm('POST', `${url}/delete`, { confirm: no, reason: 'x' })).data.code, 'MONEY_WAITING');
            await a.model('TransferReceipt').deleteOne({ _id: slip._id });
        });

        const sara = await a.login(user);
        assert.equal(sara.status, 200);
        assert.ok(await Notification.countDocuments({ $or: [{ titleAr: /سارة/ }, { bodyAr: /0551112233/ }] }) > 0, 'the staff were told about her request');

        await t.test('the whole customer: nothing personal is left, and what was paid stays', async () => {
            const r = await as.gm('POST', `${url}/delete`, { confirm: no.toLowerCase(), reason: 'طلب العميلة' });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            assert.equal(r.data.account, true);
            const left = JSON.stringify([
                await User.findById(user._id).lean(), await Customer.find({ _id: { $in: [file._id, old._id] } }).lean(), await a.model('Inquiry').findById(order._id).lean(),
                await a.model('CustomerEvent').find({ customer: file._id }).lean(), await a.model('CustomerNote').find({ customer: file._id }).lean(),
                await Notification.find({ type: { $ne: 'customer_deleted' } }).lean()
            ]);
            for (const x of ['سارة', 'Sara', '0551112233', '551112233', '0559998877', user.email]) assert.ok(!left.includes(x), `still there: ${x}`);
            assert.equal(await storage.get(id.key), null);
            assert.equal(await a.model('CustomerDocument').countDocuments({ customer: file._id }), 0);
            const [h, n] = await Promise.all([F.Charge.findById(half._id).lean(), F.Charge.findById(none._id).lean()]);
            assert.deepEqual([h.status, h.netAmount, n.status], ['active', 400, 'cancelled']);
            assert.equal((await F.Payment.findById(paid.data.item._id).lean()).amount, 400);
            assert.equal((await a.model('Enrollment').findById(enrollment._id).lean()).status, 'withdrawn');
            assert.equal((await a.model('CohortMember').findById(member._id).lean()).status, 'removed');
            assert.equal((await sara('GET', '/api/auth/me')).status, 401);
            assert.equal((await a.login(user)).status, 401);
        });
        await t.test('the customer is nowhere in the lists or the search', async () => {
            for (const q of ['', '&archived=true', '&tab=accounts', '&tab=forms']) {
                const d = (await as.owner('GET', `/api/v2/customers?limit=100${q}`)).data;
                assert.ok(!d.items.some((c) => c.id === String(file._id)), q);
            }
            assert.equal((await as.owner('GET', `/api/v2/customers/lookup?q=${no}`)).data.items.length, 0);
            assert.ok(!(await as.owner('GET', `/api/v2/customers/search?q=${encodeURIComponent('محذوف')}`)).data.items.some((c) => c.id === String(file._id)));
            assert.ok(!(await as.owner('GET', '/api/v2/web-orders?state=all')).data.items.some((x) => String(x.id) === String(order._id)));
            assert.ok(!(await as.owner('GET', '/api/v2/customer-accounts')).data.items.some((x) => x._id === String(user._id)));
        });
        await t.test('the chairman and the employee are told who and why, and the log keeps it', async () => {
            for (const u of [owner, mona]) {
                const n = await Notification.findOne({ user: u._id, type: 'customer_deleted' }).lean();
                assert.match(n.titleAr, new RegExp(no));
                assert.match(n.bodyAr, /Gm.*طلب العميلة/);
            }
            assert.equal(await Notification.countDocuments({ user: gm._id, type: 'customer_deleted' }), 0);
            const log = await a.model('AuditLog').findOne({ action: 'customer.deleted' }).lean();
            assert.match(log.summary, new RegExp(no));
            assert.equal(log.reason, 'طلب العميلة');
            assert.ok(!a.mail.outbox.some((x) => x.to === user.email && /حُذف|تم حذف/.test(x.subject)), 'no email unless it was asked for');
        });
        await t.test('what is left can be read and not written in, and is not deleted twice', async () => {
            const c = (await as.owner('GET', url)).data.item;
            assert.ok(c.erasedAt);
            assert.deepEqual([c.permissions.canEdit, c.permissions.canArchive, c.permissions.canManage, c.permissions.sections.financial], [false, false, false, true]);
            assert.ok((await as.owner('PUT', url, { nameAr: 'رجع', __v: c.__v })).status >= 400);
            assert.ok((await as.owner('POST', '/api/v2/charges', { customer: String(file._id), description: 'x', currency: 'SAR', listAmount: 5 })).status >= 400);
            for (const paper of [{ kind: 'statement' }, { kind: 'quote', programs: [String(program._id)] }]) {
                const r = await as.owner('POST', '/api/v2/issued-documents', { customer: String(file._id), ...paper });
                assert.deepEqual([r.status, r.data.code], [409, 'DELETED'], paper.kind);
            }
            assert.equal((await as.owner('POST', `${url}/delete`, { confirm: no, reason: 'x' })).status, 404);
        });
        await t.test('the same phone and email can come back as somebody new', async () => {
            const r = await as.mona('POST', '/api/v2/customers', { nameAr: 'سارة من جديد', source: 'walk_in', contact: { phone: '0551112233', email: user.email } });
            assert.equal(r.status, 201, JSON.stringify(r.data));
        });

        await t.test('the website account alone: the file stays, and can have an account again', async () => {
            const u = await a.user('customer', 'Omar', { phone: '0552223344' });
            const c = await a.customer('عمر', { owner: mona._id, user: u._id, contact: { phone: '0552223344', email: u.email } });
            const twin = await a.customer('عمر تاني', { user: u._id });
            assert.equal((await as.gm('POST', `/api/v2/customer-accounts/${u._id}/delete`, { confirm: 'x', reason: 'x' })).data.code, 'CONFIRM');
            const r = await as.gm('POST', `/api/v2/customer-accounts/${u._id}/delete`, { confirm: c.customerNo, reason: 'عايز إيميل تاني', tellCustomer: true });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            const now = await Customer.findById(c._id).lean();
            assert.deepEqual([now.nameAr, now.user, now.contact.phone, now.archived, now.erasedAt], ['عمر', null, '0552223344', false, null]);
            assert.equal((await Customer.findById(twin._id).lean()).user, null);
            assert.equal((await a.login(u)).status, 401);
            const bye = a.mail.outbox.find((x) => x.to === u.email);
            assert.ok(bye && !/بناءً على طلبك/.test(bye.text));
            const again = await as.mona('POST', `/api/v2/customers/${c._id}/account`, { email: u.email });
            assert.equal(again.status, 201, JSON.stringify(again.data));
        });
        await t.test('a staff account is never deleted from here', async () => {
            const c = await a.customer('موظف كان عميل', { user: mona._id });
            assert.equal((await as.gm('GET', `/api/v2/customers/${c._id}/deletion`)).data.account.staff, true);
            assert.equal((await as.gm('POST', `/api/v2/customer-accounts/${mona._id}/delete`, { confirm: c.customerNo, reason: 'x' })).data.code, 'STAFF');
            const r = await as.gm('POST', `/api/v2/customers/${c._id}/delete`, { confirm: c.customerNo, reason: 'x' });
            assert.deepEqual([r.status, r.data.account], [200, false]);
            assert.equal((await User.findById(mona._id)).status, 'active');
            assert.equal((await as.mona('GET', '/api/auth/me')).status, 200);
        });
        await t.test('one that stopped half way is finished by the hourly job, without a goodbye email', async () => {
            const u = await a.user('customer', 'Half');
            const c = await a.customer('نص الطريق', { user: u._id });
            await User.updateOne({ _id: u._id }, { $set: { status: 'disabled', deletion: { requestedAt: new Date(), dueAt: new Date(), by: gm._id } } });
            const done = await require('../../modules/core/accountDeletion').runDue(new Date(Date.now() + 1000));
            assert.deepEqual(done, { due: 1, erased: 1 });
            assert.ok((await Customer.findById(c._id).lean()).erasedAt);
            assert.ok((await User.findById(u._id).lean()).deletedAt);
            assert.ok(!a.mail.outbox.some((x) => x.to === u.email));
        });
    } finally {
        await a.stop();
    }
});
