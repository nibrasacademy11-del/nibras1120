// The customers page keeps apart who registered with a form and who has an account (29 Dec 2026).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { skip, start } = require('../support/app');

test('the tabs of the customers page', { skip }, async (t) => {
    const a = await start();
    try {
        const Inquiry = a.model('Inquiry');
        const gm = await a.user('assistant', 'Gm'), mona = await a.user('employee', 'Mona');
        const day = (n) => new Date(Date.now() - n * 864e5);
        const form = (c, program, at, nameEn = 'Test Name') => Inquiry.create({ name: c.nameAr, phone: '0500000000', message: 'x', programOrService: program, customer: c._id, application: { nameEn }, createdAt: at });
        const user = await a.user('customer', 'Client');
        const old = await a.customer('عميل قديم', { registeredAt: day(300), contact: { phone: '0500000001' } });
        const byForm = await a.customer('استمارة', { registeredAt: day(3), sourceDetail: 'application_form', owner: mona._id });
        const both = await a.customer('الاتنين', { registeredAt: day(40), user: user._id });
        const account = await a.customer('حساب بس', { registeredAt: day(2), user: (await a.user('customer', 'Second'))._id });
        const message = await a.customer('رسالة', { registeredAt: day(1), sourceDetail: 'contact_form' });
        const hand = await a.customer('كتبه موظف', { registeredAt: day(1) });
        await form(byForm, 'إدارة المشاريع', day(3));
        await form(both, 'الجودة', day(10));
        await form(old, 'التسويق', day(0));
        await form(old, 'برنامج أقدم', day(200));
        await Inquiry.create({ name: 'رسالة', phone: '0500000002', message: 'سؤال', customer: message._id });

        const boss = await a.login(gm), emp = await a.login(mona);
        const list = async (who, query) => { const r = await who('GET', `/api/v2/customers?limit=50&${query}`); assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data; };
        const names = (d) => d.items.map((c) => c.nameAr);

        await t.test('forms: the latest form first, with the program chosen; a message is not a form', async () => {
            const d = await list(boss, 'tab=forms');
            assert.deepEqual(names(d), ['عميل قديم', 'استمارة', 'الاتنين']);
            assert.deepEqual(d.items.map((c) => c.form.program), ['التسويق', 'إدارة المشاريع', 'الجودة']);
            assert.equal(d.total, 3);
        });
        await t.test('accounts: whoever has one, with the email they sign in with', async () => {
            const d = await list(boss, 'tab=accounts');
            assert.deepEqual(names(d), ['حساب بس', 'الاتنين']);
            assert.equal(d.items[1].account.email, user.email);
            assert.ok(d.items[1].account.since);
        });
        await t.test('the numbers beside the tabs, with the filters and within what the person may see', async () => {
            assert.deepEqual((await list(boss, 'counts=1')).counts, { all: 6, forms: 3, accounts: 2 });
            assert.deepEqual((await list(boss, 'counts=1&tab=accounts&unassigned=1')).counts, { all: 5, forms: 2, accounts: 2 });
            assert.deepEqual((await list(emp, 'counts=1')).counts, { all: 1, forms: 1, accounts: 0 });
            assert.deepEqual(names(await list(emp, 'tab=forms')), ['استمارة']);
        });
        await t.test('pages follow one another', async () => {
            const r = await boss('GET', '/api/v2/customers?tab=forms&limit=2&page=2');
            assert.deepEqual(names(r.data), ['الاتنين']);
        });
        await t.test('merging takes the form along, and a file merged before counts for the one that was kept', async () => {
            const target = (await boss('GET', `/api/v2/customers/${hand._id}`)).data.item;
            const r = await boss('POST', `/api/v2/customers/${hand._id}/merge`, { sourceId: String(byForm._id), reason: 'نفس الشخص', __v: target.__v });
            assert.equal(r.status, 200, JSON.stringify(r.data));
            assert.equal(r.data.moved.requests, 1);
            // as merges were before: the form stayed on the merged file
            await Inquiry.updateMany({ customer: hand._id }, { $set: { customer: byForm._id } });
            assert.deepEqual(names(await list(boss, 'tab=forms')), ['عميل قديم', 'كتبه موظف', 'الاتنين']);
        });
    } finally {
        await a.stop();
    }
});
