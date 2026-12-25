// What may be written in each kind of field (21 Nov 2026): Arabic names in Arabic letters only,
// English names in English letters only, numbers as digits only. One file for the website, the
// staff portal and the server, so a value refused in a form is refused on the server too.
// Plain script: window.NibrasRules in a browser, require() in Node.
//
// check(kind, value) -> { ok, value, message: { ar, en } }   value: the cleaned value
//   kinds: nameAr, nameEn, phone, digits, nationalId, passport, email, customerNo

(function (root) {
    const ARABIC_DIGITS = /[٠-٩۰-۹]/g;
    // Arabic and Persian digits typed on an Arabic keyboard become 0-9
    const toAscii = (s) => String(s == null ? '' : s).replace(ARABIC_DIGITS, (d) => {
        const c = d.charCodeAt(0);
        return String(c >= 0x06F0 ? c - 0x06F0 : c - 0x0660);
    });
    const squeeze = (s) => toAscii(s).replace(/\s+/g, ' ').trim();

    // Arabic letters and their marks (no digits, no Latin letters)
    const ARABIC = /^[ء-غف-يً-ٰٟ-ۓۺ-ۿ ]+$/;
    const ENGLISH = /^[A-Za-z][A-Za-z .'-]*$/;
    const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    // "ahmed el-sayed" -> "Ahmed El-Sayed"
    const titleCase = (s) => s.toLowerCase().replace(/(^|[\s'-])([a-z])/g, (m, a, b) => a + b.toUpperCase());

    const MESSAGES = {
        nameAr: { ar: 'اكتب الاسم بالحروف العربي بس (من غير أرقام أو حروف إنجليزي)', en: 'Write the name in Arabic letters only' },
        nameEn: { ar: 'اكتب الاسم بالحروف الإنجليزي بس', en: 'Write the name in English letters only' },
        phone: { ar: 'رقم الموبايل أرقام بس (من 7 لـ 15 رقم، ومسموح + في الأول)', en: 'The mobile number is digits only (7 to 15, + allowed first)' },
        digits: { ar: 'أرقام بس', en: 'Digits only' },
        nationalId: { ar: 'رقم الهوية أرقام بس (من 5 لـ 20 رقم)', en: 'The national ID is digits only (5 to 20)' },
        passport: { ar: 'رقم الجواز حروف إنجليزي وأرقام بس', en: 'The passport number is English letters and digits only' },
        email: { ar: 'الإيميل مش مكتوب صح', en: 'The email is not valid' },
        customerNo: { ar: 'رقم العميل: حروف إنجليزي وأرقام وشرطة بس (من 3 لـ 20)', en: 'Customer number: English letters, digits and dashes (3 to 20)' }
    };

    function check(kind, raw) {
        const v = squeeze(raw);
        const res = (ok, value) => ({ ok, value, message: ok ? null : MESSAGES[kind] });
        if (!v) return res(true, '');
        switch (kind) {
            case 'nameAr': return res(ARABIC.test(v) && /[ء-ي]/.test(v), v);
            case 'nameEn': return ENGLISH.test(v) ? res(true, titleCase(v)) : res(false, v);
            case 'phone': {
                const p = v.replace(/[\s()-]/g, '');
                return res(/^\+?\d{7,15}$/.test(p), p);
            }
            case 'digits': return res(/^\d+$/.test(v), v);
            case 'nationalId': {
                const d = v.replace(/[\s-]/g, '');
                return res(/^\d{5,20}$/.test(d), d);
            }
            case 'passport': {
                const p = v.replace(/[\s-]/g, '').toUpperCase();
                return res(/^[A-Z0-9]{5,20}$/.test(p), p);
            }
            case 'email': {
                const e = v.replace(/\s/g, '').toLowerCase();
                return res(EMAIL.test(e), e);
            }
            case 'customerNo': {
                const n = v.replace(/\s/g, '').toUpperCase();
                return res(/^[A-Z0-9][A-Z0-9-]{2,19}$/.test(n), n);
            }
            default: return res(true, v);
        }
    }

    // While typing: what kind of letters a field refuses outright
    const blocks = { nameAr: /[A-Za-z0-9٠-٩]/, nameEn: /[؀-ۿ0-9]/, phone: /[^\d+\s()٠-٩-]/, digits: /[^\d٠-٩]/, nationalId: /[^\d\s٠-٩-]/, passport: /[^A-Za-z0-9\s-]/ };

    const api = { check, toAscii, squeeze, titleCase, MESSAGES, blocks };
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.NibrasRules = api;
}(typeof window !== 'undefined' ? window : null));
