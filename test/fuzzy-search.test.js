// The flexible customer search (21 Nov 2026): a part of a number, one digit off, a name written
// another way.
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../lib/fuzzySearch');

const people = [
    { customerNo: 'NB-002511', nameAr: 'إسلام ياسين محمد', nameEn: 'Islam Yassin', contact: { phoneNorm: '201001234567', email: 'islam@x.com' } },
    { customerNo: 'MT-M2511', previousNumbers: ['NB-000077'], nameAr: 'سمية محمد', nameEn: 'Somaya Mohamed', contact: { phoneNorm: '966501112233' } },
    { customerNo: 'NB-000300', nameAr: 'عبدالعظيم رمضان', contact: { phoneNorm: '201112223334' } }
];
const top = (q) => { const r = F.rank(q, people)[0]; return r ? [r.c.customerNo, r.score >= 100 ? 'exact' : 'close'] : null; };

test('numbers: the whole, a part, one digit off, an old number', () => {
    assert.deepEqual(top('NB-002511'), ['NB-002511', 'exact']);
    assert.deepEqual(top('00251'), ['NB-002511', 'close']);
    assert.deepEqual(top('NB-002515'), ['NB-002511', 'close']);
    assert.deepEqual(top('mt-m2511'), ['MT-M2511', 'exact']);
    assert.deepEqual(top('000077'), ['MT-M2511', 'exact'], 'a number the file had before');
});

test('mobiles: with or without the leading zero / country code, one digit off', () => {
    assert.equal(top('01001234567')[0], 'NB-002511');
    assert.equal(top('1001234567')[0], 'NB-002511');
    assert.deepEqual(top('01001234568'), ['NB-002511', 'close']);
});

test('names: hamza, ta marbuta and ya do not matter, nor the order; English without capitals', () => {
    assert.equal(top('اسلام')[0], 'NB-002511');
    assert.equal(top('ياسين اسلام')[0], 'NB-002511');
    assert.equal(top('سميه')[0], 'MT-M2511');
    assert.equal(top('somya')[0], 'MT-M2511', 'one letter missing');
    assert.equal(top('رمضن')[0], 'NB-000300');
    assert.equal(F.rank('xyz unknown', people).length, 0);
});
