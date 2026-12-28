const test = require('node:test');
const assert = require('node:assert');
const D = require('../assets/js/doc-nibras.js');

test('an amount in Arabic words, as a receipt writes it', () => {
    assert.equal(D.words(11400), 'أحد عشر ألفاً وأربعمائة');
    assert.equal(D.words(3500), 'ثلاثة آلاف وخمسمائة');
    assert.equal(D.words(200000), 'مائتا ألف');
    assert.equal(D.words(1250000), 'مليون ومائتان وخمسون ألفاً');
    assert.equal(D.amountInWords(1500.5, 'SAR'), 'فقط ألف وخمسمائة ريال سعودي و50 من 100 لا غير');
    assert.equal(D.amountInWords(10, 'XXX'), '', 'an unknown currency is not guessed');
});

test('each paper is named after its number and the person, and says when it is not valid', () => {
    const p = { receiptNo: 'RC-1', status: 'voided', voidReason: 'خطأ', amount: 5, currency: 'EGP', method: 'cash', customer: { nameAr: 'علي', customerNo: 'NB-1' } };
    const r = D.receipt({ item: p });
    assert.equal(r.file, 'إيصال RC-1 - علي');
    assert.equal(r.stamp[0], 'ملغى');
    const s = D.issued({ item: { kind: 'statement', no: 'ST-1', status: 'cancelled', name: 'علي', payments: [], totals: [], remaining: [], programs: [] } });
    assert.equal(s.stamp[0], 'ملغى');
});

test('names and notes cannot carry HTML into a paper', () => {
    const s = D.issued({ item: { kind: 'statement', no: 'ST-1', name: '<img src=x>', payments: [{ receiptNo: 'R', forWhat: '<b>x' }], totals: [], remaining: [], programs: ['<i>'] } });
    const all = JSON.stringify(s.blocks);
    assert.ok(!all.includes('<img') && !all.includes('<b>x') && !all.includes('<i>،'));
});
