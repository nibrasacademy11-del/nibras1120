// The input rules (21 Nov 2026): Arabic names in Arabic letters, English names in English letters,
// numbers as digits; Arabic digits become 0-9 and extra spaces go.
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../assets/js/input-rules');
const { clean } = require('../lib/inputCheck');

test('Arabic names take Arabic letters only', () => {
    assert.deepEqual([R.check('nameAr', '  إسلام   ياسين ').ok, R.check('nameAr', '  إسلام   ياسين ').value], [true, 'إسلام ياسين']);
    assert.equal(R.check('nameAr', 'محمد ahmed').ok, false);
    assert.equal(R.check('nameAr', 'محمد ٢').ok, false);
    assert.equal(R.check('nameAr', '').ok, true, 'empty is left to "required"');
});

test('English names take English letters only and get their capitals', () => {
    assert.equal(R.check('nameEn', "ahmed el-sayed o'neil").value, "Ahmed El-Sayed O'Neil");
    assert.equal(R.check('nameEn', 'أحمد').ok, false);
    assert.equal(R.check('nameEn', 'Ahmed 2').ok, false);
});

test('numbers are digits; Arabic digits become 0-9', () => {
    assert.equal(R.check('phone', '٠١٠ ١٢٣٤-٥٦٧٨').value, '01012345678');
    assert.equal(R.check('phone', '+966 50 123 4567').value, '+966501234567');
    assert.equal(R.check('phone', '0100').ok, false, 'too short');
    assert.equal(R.check('phone', '01o12345678').ok, false);
    assert.equal(R.check('nationalId', '2950 1012 345').value, '29501012345');
    assert.equal(R.check('nationalId', 'A1234567').ok, false);
    assert.equal(R.check('passport', 'a12 345 67').value, 'A1234567');
    assert.equal(R.check('email', ' Sara@Mail.COM ').value, 'sara@mail.com');
    assert.equal(R.check('customerNo', 'mt-m2511').value, 'MT-M2511');
});

test('the server refuses a wrong value with the field named', () => {
    assert.equal(clean('nameAr', undefined), undefined, 'a field not sent stays unsent');
    assert.throws(() => clean('nameAr', 'Sara'), (e) => e.status === 400 && e.code === 'INVALID_INPUT' && e.field === 'nameAr' && /الاسم بالعربي/.test(e.message));
});
