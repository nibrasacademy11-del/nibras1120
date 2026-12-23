const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

test('portal dates write the month out and use the same digits as amounts', async () => {
    const { dayText, dateTimeText } = await import(pathToFileURL(path.join(__dirname, '..', 'portal', 'src', 'dates.js')));
    const at = '2026-08-28T10:50:00Z';
    assert.equal(dayText(at, 'ar'), '28 أغسطس 2026');
    assert.equal(dayText(at, 'en'), '28 Aug 2026');
    assert.match(dateTimeText(at, 'ar'), /^28 أغسطس 2026/);
    assert.doesNotMatch(dateTimeText(at, 'ar') + dayText(at, 'ar'), /[\u0660-\u0669\u200e\u200f]/, 'no Arabic-Indic digits, no hidden marks');
    assert.equal(dayText(null, 'ar'), '—');
    assert.equal(dateTimeText('', 'en'), '—');
});
