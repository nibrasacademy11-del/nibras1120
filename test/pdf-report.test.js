const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../lib/reportWords');
const { buildReportPdf } = require('../lib/pdfReport');
const { REPORTS } = require('../modules/reports/registry');

const spec = (rows, more = {}) => ({ lang: 'ar', title: 'تقرير العملاء', subtitle: 'Customers', facts: [['التاريخ', '29 ديسمبر 2026']], cards: [{ label: 'عدد السجلات', value: String(rows.length) }], columns: [{ label: 'الرقم', solid: true }, { label: 'الاسم' }, { label: 'المبلغ', num: true, solid: true }], rows, empty: 'لا توجد بيانات', academy: { nameAr: 'أكاديمية نبراس', nameEn: 'Nibras' }, footer: 'أعدّه', ...more });
const pagesOf = (buf) => (buf.toString('latin1').match(/\/Type \/Page\b(?!s)/g) || []).length;

test('a report is a PDF, and a long one goes on over more pages', async () => {
    const one = await buildReportPdf(spec([['NB-1', 'محمد (الرياض)', '1,500']]));
    assert.equal(one.subarray(0, 5).toString(), '%PDF-');
    assert.equal(pagesOf(one), 1);
    const long = await buildReportPdf(spec(Array.from({ length: 200 }, (_, i) => [`NB-${i}`, 'سارة محمود', '10'])));
    assert.ok(pagesOf(long) > 4);
});

test('an empty report, very long words, emoji and missing values do not stop it', async () => {
    assert.equal(pagesOf(await buildReportPdf(spec([]))), 1);
    const odd = await buildReportPdf(spec([['', 'x'.repeat(400), null], [undefined, '😀 مرحبا \u200f', '5'], ['NB', 'كلمة '.repeat(80), '0']], { lang: 'en', landscape: true }));
    assert.equal(odd.subarray(0, 5).toString(), '%PDF-');
});

test('stored values are written in words', () => {
    assert.equal(W.cellText('customers', { key: 'status' }, 'lead', 'ar'), 'عميل محتمل');
    assert.equal(W.cellText('payments', { key: 'method' }, 'bank_transfer', 'en'), 'Bank transfer');
    assert.equal(W.cellText('payments', { key: 'amount', type: 'money' }, 1250.5, 'ar'), '1,250.5');
    assert.equal(W.cellText('payments', { key: 'refunded', type: 'money' }, 0, 'ar'), '0');
    assert.equal(W.cellText('payments', { key: 'currency' }, 'SAR', 'ar'), 'ر.س');
    assert.equal(W.cellText('tasks', { key: 'late' }, '✓', 'ar'), 'نعم');
    assert.equal(W.cellText('revenue_expenses', { key: 'month' }, '2026-12', 'ar'), 'ديسمبر 2026');
    assert.equal(W.cellText('complaints', { key: 'hours', type: 'number' }, null, 'ar'), '');
});

test('every choice of every report has its Arabic name', () => {
    for (const r of REPORTS) for (const f of r.filters || []) {
        assert.ok(W.FILTER[f.key], `${r.id}: ${f.key}`);
        for (const o of f.options || []) assert.ok(W.named(r.id, f.key, o), `${r.id}: ${f.key} ${o}`);
    }
});
