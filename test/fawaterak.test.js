// (28 Dec 2026) Talking to Fawaterak: when it is on, whose notices are believed, and how an invoice is read.
const test = require('node:test');
const assert = require('node:assert/strict');
const fw = require('../lib/fawaterak');

const KEY = 'unit-test-key-0123456789';
const LOCAL = 'mongodb://127.0.0.1:27017/x';
function env(over) {
    const before = {};
    const all = { FAWATERAK_API_KEY: KEY, FAWATERAK_MODE: 'test', MONGO_URI: LOCAL, ...over };
    for (const [k, v] of Object.entries(all)) { before[k] = process.env[k]; if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    return () => { for (const [k, v] of Object.entries(before)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } };
}

test('test payments are only possible on a database on this machine', () => {
    for (const [over, mode] of [
        [{}, 'test'],
        [{ MONGO_URI: 'mongodb://localhost/x?replicaSet=rs0' }, 'test'],
        [{ MONGO_URI: 'mongodb+srv://u:p@cluster.mongodb.net/nibras' }, null],
        [{ MONGO_URI: 'mongodb://u:p@10.0.0.4:27017/nibras' }, null],
        [{ MONGO_URI: 'mongodb://127.0.0.1.evil.example/nibras' }, null],
        [{ FAWATERAK_MODE: 'live', MONGO_URI: 'mongodb+srv://u:p@cluster.mongodb.net/nibras' }, 'live'],
        [{ FAWATERAK_MODE: undefined }, null],
        [{ FAWATERAK_MODE: 'anything' }, null],
        [{ FAWATERAK_API_KEY: '' }, null]
    ]) {
        const undo = env(over);
        const c = fw.config();
        undo();
        assert.equal(c ? c.mode : null, mode, JSON.stringify(over));
    }
});

test('only a notice signed with our key says which invoice to ask about', () => {
    const undo = env();
    try {
        const n = { invoice_id: 1114180, invoice_key: 'xI8lR5', payment_method: 'Mastercard-Visa', invoice_status: 'paid' };
        const good = fw._sign('InvoiceId=1114180&InvoiceKey=xI8lR5&PaymentMethod=Mastercard-Visa', KEY);
        assert.equal(fw.invoiceOfNotice({ ...n, hashKey: good }), '1114180');
        assert.equal(fw.invoiceOfNotice({ ...n, hashKey: good.toUpperCase() }), '1114180');
        assert.equal(fw.invoiceOfNotice({ ...n, invoice_id: 1114181, hashKey: good }), null);
        assert.equal(fw.invoiceOfNotice({ ...n, hashKey: fw._sign('InvoiceId=1114180&InvoiceKey=xI8lR5&PaymentMethod=Mastercard-Visa', 'other') }), null);
        for (const bad of [n, { ...n, hashKey: '' }, { ...n, hashKey: { $ne: '' } }, { ...n, hashKey: [good] , invoice_key: 'zz' }, null, 'x', {}]) assert.equal(fw.invoiceOfNotice(bad), null);
        const cancel = { referenceId: '778586510', status: 'EXPIRED', paymentMethod: 'Fawry', transactionId: 2061562 };
        assert.equal(fw.invoiceOfNotice({ ...cancel, hashKey: fw._sign('referenceId=778586510&PaymentMethod=Fawry', KEY) }), '2061562');
    } finally { undo(); }
});

test('an invoice is read the same whatever way they write it', () => {
    const x = fw.parseInvoice({ invoice_id: 5, invoice_key: 'k', currency: 'SR', total: '1200.50', total_paid: '1200.50', paid: 1, paid_at: '2026-12-28T10:00:00.000000Z', pay_load: '{"ref":"NB-1"}', payment_method: 'Card', commission: '3.5' });
    assert.deepEqual([x.invoiceId, x.ref, x.currency, x.total, x.totalPaid, x.paid, x.fee], ['5', 'NB-1', 'SAR', 1200.5, 1200.5, true, 3.5]);
    assert.equal(x.paidAt.toISOString(), '2026-12-28T10:00:00.000Z');
    assert.deepEqual([x.feeCurrency, x.taken], ['', null]);
    // as they really answered for a paid riyal invoice: the card was charged in pounds
    const z = fw.parseInvoice({ invoice_id: 1, currency: 'SR', total: 3300, total_paid: '3300.00', paid: 1, commission: 1492.14, onecommision: { commission_currency: 'EGP' }, invoice_transactions: [{ status: 'Failed', transactionAmount: 1, transactionCurrency: 'EGP' }, { status: 'Success', transactionAmount: 47487, transactionCurrency: 'EGP' }] });
    assert.deepEqual([z.currency, z.totalPaid, z.fee, z.feeCurrency, z.taken], ['SAR', 3300, 1492.14, 'EGP', { amount: 47487, currency: 'EGP' }]);
    const y = fw.parseInvoice({ invoice_id: '5', currency: 'EGP', total: 10, paid: 0, pay_load: 'not json' });
    assert.deepEqual([y.paid, y.ref, y.totalPaid, y.paidAt], [false, '', null, null]);
    assert.equal(fw.parseInvoice({ paid: '0' }).paid, false);
});

test('names: both parts are always there', () => {
    assert.deepEqual(fw.names('سالم أحمد علي'), { first_name: 'سالم', last_name: 'أحمد علي' });
    assert.deepEqual(fw.names('سالم'), { first_name: 'سالم', last_name: '-' });
    assert.deepEqual(fw.names(''), { first_name: 'عميل', last_name: '-' });
});
