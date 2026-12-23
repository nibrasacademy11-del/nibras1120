const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// 23 Dec 2026: the code of a new bank account could not be typed, because its field showed f.code and
// saved what was typed under another name. Every form field must save under the name it shows.
test('every portal form field saves under the name it shows', () => {
    const root = path.join(__dirname, '..', 'portal', 'src');
    const files = fs.readdirSync(root, { recursive: true }).map(String).filter((f) => f.endsWith('.jsx'));
    const wrong = [];
    let checked = 0;
    for (const file of files) {
        const text = fs.readFileSync(path.join(root, file), 'utf8');
        for (const m of text.matchAll(/(?:value|checked)=\{(?:!!)?\w+\.(\w+)(?:\s*(?:\|\||\?\?)[^}]*)?\}[^<>]*?onChange=\{\w+\('(\w+)'/g)) {
            checked += 1;
            if (m[1] !== m[2]) wrong.push(`${file}: shows ${m[1]}, saves ${m[2]}`);
        }
    }
    assert.ok(checked > 150, `only ${checked} fields were found`);
    assert.deepEqual(wrong, []);
});
