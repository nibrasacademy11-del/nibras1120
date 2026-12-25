// Text search in the lists (lib/looseMatch): a part of the value, the usual spellings the same
const test = require('node:test');
const assert = require('node:assert');
const { looseRx, digitsOf } = require('../lib/looseMatch');

test('a part of the name is enough, and the usual Arabic spellings count the same', () => {
    assert.ok(looseRx('احمد').test('أحمد سمير'));
    assert.ok(looseRx('ساره').test('سارة محمود'));
    assert.ok(looseRx('مصطفي').test('يوسف إبراهيم مصطفى'));
    assert.ok(looseRx('مومن').test('مؤمن'));
    assert.ok(looseRx('Mazen').test('mazen abdelrahman'));
});

test('more letters, fewer results; a wrong extra letter finds nothing', () => {
    assert.ok(looseRx('ماز').test('مازن عبد الرحمن'));
    assert.ok(!looseRx('مازنن').test('مازن عبد الرحمن'));
});

test('spaces match any spacing; Arabic digits match Western ones', () => {
    assert.ok(looseRx('عبد  الرحمن').test('مازن عبد الرحمن'));
    assert.ok(looseRx('٠١٠٢').test('01028888888'));
    assert.equal(digitsOf('٠١٠ ٢٨'), '01028');
});

test('what is typed is never read as a pattern', () => {
    assert.ok(!looseRx('a.b').test('axb'));
    assert.ok(looseRx('(1)').test('call (1)'));
    assert.equal(looseRx('   '), null);
});
