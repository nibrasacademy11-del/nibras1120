// Flexible customer search (21 Nov 2026): finds a customer even when what was typed is a little
// off. Pure functions, so the rules are tested on their own.
//   numbers: a part of the number, or one digit wrong / missing / extra (two for long numbers)
//   Arabic names: أ إ آ ا, ة ه, ى ي, ؤ و, ئ ي and the marks do not matter, nor the order of names
//   English: no capitals, a part of the name, or one letter off in a longer name

const AR_DIGITS = /[٠-٩۰-۹]/g;
const toAscii = (s) => String(s || '').replace(AR_DIGITS, (d) => String(d.charCodeAt(0) >= 0x06F0 ? d.charCodeAt(0) - 0x06F0 : d.charCodeAt(0) - 0x0660));

function normText(s) {
    return toAscii(s)
        .toLowerCase()
        .replace(/[ً-ٰٟـ]/g, '') // marks and tatweel
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .replace(/ؤ/g, 'و')
        .replace(/ئ/g, 'ي')
        .replace(/[^\p{L}\p{N}@.]+/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}
const digitsOf = (s) => toAscii(s).replace(/\D/g, '');

// Levenshtein distance, stopping early once it passes max
function distance(a, b, max = 2) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i += 1) {
        const cur = [i];
        let best = i;
        for (let j = 1; j <= b.length; j += 1) {
            cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            if (cur[j] < best) best = cur[j];
        }
        if (best > max) return max + 1;
        prev = cur;
    }
    return prev[b.length];
}

// How well one number matches: 100 the same, 80 a part of it, 60 one digit off, 45 two off (long)
function scoreNumber(q, value) {
    if (!q || !value) return 0;
    if (q === value) return 100;
    if (q.length >= 3 && value.includes(q)) return 80 - Math.min(15, value.length - q.length);
    if (q.length >= 5) {
        const d = distance(q, value, 2);
        if (d === 1) return 60;
        if (d === 2 && q.length >= 8) return 45;
    }
    return 0;
}

// How well a name matches: 100 the same, 75 contains the words typed, 50 each word close
function scoreName(q, name) {
    if (!q || !name) return 0;
    if (q === name) return 100;
    const qw = q.split(' ').filter(Boolean);
    const nw = name.split(' ').filter(Boolean);
    // every word typed is a whole word of the name (any order): the same name, not a close one
    if (qw.every((w) => nw.includes(w))) return 100;
    if (name.includes(q)) return 85;
    if (qw.every((w) => nw.some((n) => n.startsWith(w)))) return 75;
    if (qw.every((w) => nw.some((n) => n.includes(w) || (w.length >= 4 && distance(w, n, 1) <= 1)))) return 55;
    return 0;
}

// The best score of one customer for what was typed, and what it matched on
function scoreCustomer(query, c) {
    const qText = normText(query);
    const qDigits = digitsOf(query);
    const numbers = [c.customerNo, ...(c.previousNumbers || [])].map(digitsOf).filter(Boolean);
    const phones = [...new Set([c.contact && c.contact.phone, c.contact && c.contact.phoneNorm, c.contact && c.contact.phone2, c.contact && c.contact.whatsapp].map(digitsOf).filter(Boolean))];
    const results = [];
    // a number typed (3 digits or more, and mostly digits)
    if (qDigits.length >= 3 && qDigits.length >= qText.replace(/\s/g, '').length * 0.6) {
        for (const n of numbers) results.push([scoreNumber(qDigits, n), 'customerNo']);
        for (const p of phones) {
            results.push([scoreNumber(qDigits, p), 'phone']);
            // the same mobile written with or without the country code / the leading zero
            if (qDigits.length >= 7) {
                const qs = qDigits.replace(/^0+/, '');
                const ps = p.replace(/^0+/, '');
                results.push([scoreNumber(qs, ps) - 5, 'phone']);
                results.push([scoreNumber(qDigits.slice(-9), p.slice(-9)) - 5, 'phone']);
                // the stored number is a part of what was typed (typed with the country code)
                if (ps.length >= 7 && qs.includes(ps)) results.push([90, 'phone']);
            }
        }
    }
    // the exact customer number with its letters (MT-M2511)
    const upper = String(query).trim().toUpperCase();
    if ([c.customerNo, ...(c.previousNumbers || [])].includes(upper)) results.push([100, 'customerNo']);
    if (qText.length >= 2) {
        results.push([scoreName(qText, normText(c.nameAr)), 'name']);
        results.push([scoreName(qText, normText(c.nameEn)), 'name']);
        const email = String((c.contact && c.contact.email) || '').toLowerCase();
        if (email && qText.length >= 3 && email.includes(String(query).trim().toLowerCase())) results.push([email === String(query).trim().toLowerCase() ? 100 : 70, 'email']);
    }
    let best = [0, null];
    for (const r of results) if (r[0] > best[0]) best = r;
    return { score: best[0], on: best[1] };
}

// Ranks a list of customers: the best first, at most `limit`, nothing under `min`
function rank(query, customers, { limit = 30, min = 45 } = {}) {
    return customers
        .map((c) => ({ c, ...scoreCustomer(query, c) }))
        .filter((r) => r.score >= min)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
}

module.exports = { normText, digitsOf, distance, scoreNumber, scoreName, scoreCustomer, rank };
