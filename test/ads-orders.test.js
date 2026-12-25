// Pure rules of the website requests, the advertisements and the tools that touch the database
const test = require('node:test');
const assert = require('node:assert/strict');
const { platformOf, newCode } = require('../lib/adSource');
const { kindOf } = require('../modules/crm/orders');
const { quietFor } = require('../modules/crm/service');
const { fix } = require('../tools/fix-last-contact');
const { isLocal } = require('../tools/db');

test('the platform is known however its name was written', () => {
    for (const [from, to] of [['ig', 'instagram'], ['Instagram_Stories', 'instagram'], ['fb', 'facebook'], ['facebook.com', 'facebook'], ['TikTok', 'tiktok'], ['snap', 'snapchat'], ['google', 'google'], ['newsletter', 'other'], ['', 'other'], [undefined, 'other']]) assert.equal(platformOf(from), to, String(from));
    assert.match(newCode(), /^[a-z0-9]{6}$/);
});

test('a request is a registration form, an order or a message', () => {
    assert.equal(kindOf({ application: { nameEn: 'Sara' }, items: [] }), 'application');
    assert.equal(kindOf({ items: [{ title: 'x' }] }), 'order');
    assert.equal(kindOf({ message: 'hello', items: [] }), 'message');
});

test('nobody contacted them: never, or longer ago than the days given', () => {
    const f = JSON.stringify(quietFor(7));
    assert.match(f, /lastContactAt/);
});

test('an old contact date written by the website goes back to the last real contact', () => {
    const wrote = new Date('2026-12-05T14:10:00Z'), staff = new Date('2026-12-01T09:00:00Z');
    assert.deepEqual(fix({ lastContactAt: new Date('2026-12-05T14:10:02Z') }, { wrote }), { lastContactAt: null, lastInboundAt: wrote });
    assert.deepEqual(fix({ lastContactAt: new Date('2026-12-05T14:10:02Z') }, { wrote, staff }), { lastContactAt: staff, lastInboundAt: wrote });
    // staff called after the message: stays
    const later = new Date('2026-12-06T10:00:00Z');
    assert.deepEqual(fix({ lastContactAt: later }, { wrote, staff: later }), { lastContactAt: later, lastInboundAt: wrote });
    // nothing to change
    assert.equal(fix({ lastContactAt: later, lastInboundAt: wrote }, { wrote, staff: later }), null);
    assert.equal(fix({ lastContactAt: null }, {}), null);
});

test('a tool opens only a database on this computer, unless it is told otherwise', () => {
    for (const ok of ['mongodb://127.0.0.1:27018/nibras_demo?replicaSet=rs0', 'mongodb://localhost/x', 'mongodb://u:p@localhost:27017/x']) assert.equal(isLocal(ok), true, ok);
    for (const no of ['mongodb+srv://u:p@cluster0.example.mongodb.net/x', 'mongodb://127.0.0.1.evil.example/x', 'mongodb://10.0.0.4:27017/x', '', undefined]) assert.equal(isLocal(no), false, String(no));
});
