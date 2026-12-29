// A number or an email that is somebody's already is answered at once, with whom they are, and an
// employee cannot register it again (29 Dec 2026).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { skip, start } = require('../support/app');

test('a number or email registered before', { skip }, async (t) => {
    const a = await start();
    try {
        const Team = a.model('Team');
        const leader = await a.user('team_leader', 'Leader');
        const [mona, omar] = [await a.user('employee', 'Mona'), await a.user('employee', 'Omar')];
        const team = await Team.create({ nameAr: `فريق ${a.tag}`, leader: leader._id });
        const Employee = a.model('Employee');
        for (const [i, u] of [leader, mona, omar].entries()) await Employee.create({ user: u._id, employeeNo: `EMP-${a.tag}-${i}`, nameAr: u.name, team: team._id, history: [{ from: new Date() }] });
        const theirs = await a.customer('سارة علي محمود', { owner: mona._id, team: team._id, contact: { phone: '+966 50 777 1234', email: `sara-${a.tag}@mail.com`, whatsapp: '0533330001' } });
        const omarIn = await a.login(omar), leaderIn = await a.login(leader), monaIn = await a.login(mona);
        const add = (who, contact, extra = {}) => who('POST', '/api/v2/customers', { nameAr: 'عميل جديد', contact, ...extra });
        const check = (who, body) => who('POST', '/api/v2/customers/check-duplicates', body);

        await t.test('while typing: the number, however it is written, and who has it', async () => {
            for (const body of [{ phone: '0507771234' }, { whatsapp: '00966507771234' }, { phone2: '+966-50-777-1234' }]) {
                const r = await check(omarIn, body);
                assert.equal(r.status, 200, JSON.stringify(r.data));
                assert.equal(r.data.matches.length, 1, JSON.stringify(body));
                const m = r.data.matches[0];
                assert.deepEqual(m.from, Object.keys(body));
                assert.equal(m.customerNo, theirs.customerNo);
                assert.equal(m.owner.name, 'Mona');
                assert.equal(m.nameAr, undefined, 'the full name stays hidden from someone else’s employee');
                assert.equal(m.contact, undefined);
                assert.equal(r.data.canConfirm, false);
            }
            assert.equal((await check(omarIn, { phone: '0533330001' })).data.matches.length, 1, 'their WhatsApp number, typed as the mobile');
            assert.equal((await check(omarIn, { phone: '0507771235', email: `new-${a.tag}@mail.com` })).data.matches.length, 0);
            assert.equal((await check(leaderIn, { phone: '0507771234' })).data.canConfirm, true);
        });

        await t.test('an employee cannot register it again, even by insisting; the answer says who has it', async () => {
            for (const contact of [{ phone: '0507771234' }, { phone: '0509990000', email: `SARA-${a.tag}@mail.com` }]) {
                const r = await add(omarIn, contact, { confirmNotDuplicate: true });
                assert.equal(r.status, 409);
                assert.equal(r.data.code, 'POSSIBLE_DUPLICATE');
                assert.equal(r.data.canConfirm, false);
                assert.match(r.data.message, contact.email ? /^الإيميل ده موجود قبل كده/ : /^الرقم ده موجود قبل كده/);
                assert.ok(r.data.message.includes('مع Mona') && r.data.message.includes(theirs.customerNo), r.data.message);
            }
        });

        await t.test('a team leader may, for another person with the same number', async () => {
            assert.equal((await add(leaderIn, { phone: '0507771234' })).status, 409, 'not without saying so');
            const r = await add(leaderIn, { phone: '0507771234' }, { nameAr: 'أخو سارة', confirmNotDuplicate: true, owner: String(omar._id) });
            assert.equal(r.status, 201, JSON.stringify(r.data));
        });

        await t.test('the email a customer signs in with counts, though the file has another', async () => {
            const u = await a.user('customer', 'Site');
            await a.customer('عميل الموقع', { user: u._id, contact: { phone: '0541112222', email: `other-${a.tag}@mail.com` } });
            const r = await check(omarIn, { email: u.email });
            assert.deepEqual(r.data.matches.map((m) => m.from), [['email']]);
        });

        await t.test('editing: not onto somebody else’s mobile or email; a shared WhatsApp is only shown', async () => {
            const own = (await add(omarIn, { phone: '0561112233' })).data.item;
            const put = async (who, contact) => { const cur = (await who('GET', `/api/v2/customers/${own.id}`)).data.item; return who('PUT', `/api/v2/customers/${own.id}`, { __v: cur.__v, contact }); };
            const r = await put(omarIn, { phone: '0533330001' });
            assert.equal(r.status, 409, JSON.stringify(r.data));
            assert.equal(r.data.code, 'POSSIBLE_DUPLICATE');
            const w = await put(omarIn, { whatsapp: '0533330001' });
            assert.equal(w.status, 200, JSON.stringify(w.data));
            assert.equal(w.data.possibleDuplicates.length, 1);
            assert.equal((await put(omarIn, { phone: '0561112233', whatsapp: '0533330001', city: 'الرياض' })).status, 200, 'saving again what is there is not a new number');
            assert.equal((await put(leaderIn, { phone: '0533330001' })).status, 200, 'a team leader decides');
        });

        await t.test('the owner of the file sees their own customer in full', async () => {
            const m = (await check(monaIn, { phone: '0507771234' })).data.matches.find((x) => x.customerNo === theirs.customerNo);
            assert.equal(m.access, 'full');
            assert.equal(m.name, 'سارة علي محمود');
        });
    } finally {
        await a.stop();
    }
});
