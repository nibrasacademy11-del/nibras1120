// The server side of the input rules (assets/js/input-rules.js): every form that saves a
// customer's name, mobile, email or ID number cleans it with the same rules the page uses, and
// refuses a value in the wrong letters with a message naming the field.
const rules = require('../assets/js/input-rules');
const { HttpError } = require('./http');

const LABELS = {
    nameAr: 'الاسم بالعربي / Name in Arabic',
    nameEn: 'الاسم بالإنجليزي / Name in English',
    phone: 'الموبايل / Mobile',
    phone2: 'موبايل تاني / Second mobile',
    whatsapp: 'واتساب / WhatsApp',
    email: 'الإيميل / Email',
    nationalId: 'رقم الهوية / National ID',
    passport: 'رقم الجواز / Passport',
    customerNo: 'رقم العميل / Customer number'
};

// Returns the cleaned value ('' for empty); undefined stays undefined (the field was not sent)
function clean(kind, value, field = kind) {
    if (value === undefined) return undefined;
    const r = rules.check(kind, value);
    if (!r.ok) {
        const err = new HttpError(400, `${LABELS[field] || field}: ${r.message.ar} / ${r.message.en}`, 'INVALID_INPUT');
        err.field = field;
        throw err;
    }
    return r.value;
}

module.exports = { clean, rules, LABELS };
