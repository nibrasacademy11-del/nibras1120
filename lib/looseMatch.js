// Text search for the lists (24 Nov 2026): what was typed matches anywhere in the value, with no
// capitals and the usual Arabic spellings counted the same: أ إ آ ا, ة ه, ى ي, ؤ و, ئ ي, and
// Arabic digits typed for Western ones. More letters typed, fewer results; fewer letters, more.
const AR_DIGITS = /[٠-٩۰-۹]/g;
const toAscii = (s) => String(s || '').replace(AR_DIGITS, (d) => String(d.charCodeAt(0) >= 0x06F0 ? d.charCodeAt(0) - 0x06F0 : d.charCodeAt(0) - 0x0660));

const GROUPS = [
    ['ا', 'أ', 'إ', 'آ', 'ٱ'],
    ['ه', 'ة'],
    ['ي', 'ى', 'ئ'],
    ['و', 'ؤ']
];
const CLASS = new Map();
for (const g of GROUPS) for (const ch of g) CLASS.set(ch, `[${g.join('')}]`);
const escape = (c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// A RegExp for the text: each letter stands for its spelling group; spaces match any spacing
function looseRx(text, max = 80) {
    const t = toAscii(text).replace(/[ً-ٰٟـ]/g, '').trim().slice(0, max);
    if (!t) return null;
    const src = [...t].map((ch) => (/\s/.test(ch) ? '\\s+' : CLASS.get(ch) || escape(ch))).join('').replace(/(\\s\+)+/g, '\\s+');
    return new RegExp(src, 'i');
}

// The digits of the text, when it looks like a number someone is typing (a phone, a receipt…)
const digitsOf = (text) => toAscii(text).replace(/\D/g, '');

module.exports = { looseRx, digitsOf, toAscii };
