// The academy's identity on everything printed: name, contacts and commercial register. The academy issues
// nothing with tax (28 Dec 2026): no tax number, no VAT, no tax invoice.
// Pure helpers, so they can be unit tested.

const fieldCrypto = require('./fieldCrypto');

const PROFILE_DEFAULT = Object.freeze({
    nameAr: 'أكاديمية نبراس للتدريب والتأهيل المهني',
    nameEn: 'Nibras Academy for Training & Professional Development',
    address: '',
    phone: '',
    email: '',
    website: 'www.nibras-ac.com',
    commercialRegister: ''
});

const TEXT_FIELDS = { nameAr: 200, nameEn: 200, address: 300, phone: 80, email: 120, website: 120, commercialRegister: 40 };

// A clean profile from what the settings page sent, or null when it is not a profile
function cleanProfile(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
    const out = { ...PROFILE_DEFAULT };
    for (const [k, max] of Object.entries(TEXT_FIELDS)) {
        if (input[k] === undefined) continue;
        if (typeof input[k] !== 'string') return null;
        out[k] = input[k].trim().slice(0, max);
    }
    if (!out.nameAr) out.nameAr = PROFILE_DEFAULT.nameAr;
    return out;
}

// A short signature for the receipt's verification link, so receipt numbers cannot be tried in bulk
function receiptKey(receiptNo) {
    return fieldCrypto.blindIndex(String(receiptNo || ''), 'receipt').slice(0, 16);
}

// The same for payment statements and price quotes (the QR code carries it)
function documentKey(no) {
    return fieldCrypto.blindIndex(String(no || ''), 'document').slice(0, 16);
}

module.exports = { PROFILE_DEFAULT, cleanProfile, receiptKey, documentKey };
