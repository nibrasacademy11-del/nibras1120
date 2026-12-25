// The countries customers choose from, by one name each (24 Dec 2026). Before the list existed the
// checkout let people type, so «السعودية», «المملكة العربية السعودية» and "KSA" are one country here.

const LIST = [
    ['السعودية', 'Saudi Arabia'], ['مصر', 'Egypt'], ['الإمارات', 'United Arab Emirates'], ['الكويت', 'Kuwait'], ['قطر', 'Qatar'],
    ['البحرين', 'Bahrain'], ['عُمان', 'Oman'], ['الأردن', 'Jordan'], ['العراق', 'Iraq'], ['ليبيا', 'Libya'], ['السودان', 'Sudan'],
    ['اليمن', 'Yemen'], ['فلسطين', 'Palestine'], ['لبنان', 'Lebanon'], ['سوريا', 'Syria'], ['المغرب', 'Morocco'], ['الجزائر', 'Algeria'],
    ['تونس', 'Tunisia'], ['موريتانيا', 'Mauritania'], ['الصومال', 'Somalia'], ['جيبوتي', 'Djibouti'], ['جزر القمر', 'Comoros'],
    ['تركيا', 'Turkey'], ['إيران', 'Iran'], ['باكستان', 'Pakistan'], ['الهند', 'India'], ['ماليزيا', 'Malaysia'], ['إندونيسيا', 'Indonesia'],
    ['نيجيريا', 'Nigeria'], ['إثيوبيا', 'Ethiopia'], ['كينيا', 'Kenya'], ['جنوب أفريقيا', 'South Africa'],
    ['المملكة المتحدة', 'United Kingdom'], ['ألمانيا', 'Germany'], ['فرنسا', 'France'], ['إيطاليا', 'Italy'], ['إسبانيا', 'Spain'],
    ['هولندا', 'Netherlands'], ['السويد', 'Sweden'], ['الولايات المتحدة', 'United States'], ['كندا', 'Canada'], ['أستراليا', 'Australia'],
    ['دولة أخرى', 'Another country']
];

// Other ways the same place, or its people, are written
const ALSO = {
    'السعودية': ['المملكة العربية السعودية', 'المملكه', 'سعودي', 'ksa', 'sa', 'saudi', 'kingdom of saudi arabia'],
    'مصر': ['جمهورية مصر العربية', 'مصري', 'مصرية', 'eg', 'egyptian'],
    'الإمارات': ['الإمارات العربية المتحدة', 'إماراتي', 'إماراتية', 'دبي', 'أبوظبي', 'uae', 'ae', 'emirates'],
    'الكويت': ['كويتي', 'كويتية', 'kw'], 'قطر': ['قطري', 'قطرية', 'qa'], 'البحرين': ['بحريني', 'بحرينية', 'bh'],
    'عُمان': ['سلطنة عمان', 'عماني', 'عمانية', 'om'], 'الأردن': ['أردني', 'أردنية', 'jo'], 'العراق': ['عراقي', 'عراقية', 'iq'],
    'ليبيا': ['ليبي', 'ليبية', 'ly'], 'السودان': ['سوداني', 'سودانية', 'sd'], 'اليمن': ['يمني', 'يمنية', 'ye'],
    'فلسطين': ['فلسطيني', 'فلسطينية', 'ps'], 'لبنان': ['لبناني', 'لبنانية', 'lb'], 'سوريا': ['سوري', 'سورية', 'sy'],
    'المغرب': ['مغربي', 'مغربية', 'ma'], 'الجزائر': ['جزائري', 'جزائرية', 'dz'], 'تونس': ['تونسي', 'تونسية', 'tn'],
    'المملكة المتحدة': ['بريطانيا', 'انجلترا', 'uk', 'england'], 'الولايات المتحدة': ['أمريكا', 'امريكا', 'usa', 'us']
};

// Letters that people write in more than one way are made the same before comparing
const key = (v) => String(v || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u0652\u0654\u0655\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const MAP = new Map();
for (const [ar, en] of LIST) for (const x of [ar, en, ...(ALSO[ar] || [])]) MAP.set(key(x), ar);
const EN = Object.fromEntries(LIST);

// The country's one name (Arabic), or what was written when it is not known
function countryName(v) {
    const k = key(v);
    if (!k) return '';
    return MAP.get(k) || MAP.get(k.replace(/^ال/, '')) || MAP.get(`ال${k}`) || String(v).trim();
}

// [{ key, n }] rows with the same place counted once, most first
function mergeCounts(rows, name = countryName) {
    const out = new Map();
    for (const r of rows) {
        const k = name(r.key);
        if (k) out.set(k, (out.get(k) || 0) + r.n);
    }
    return [...out.entries()].map(([k, n]) => ({ key: k, en: EN[k] || k, n })).sort((a, b) => b.n - a.n);
}

// The country a phone number belongs to, when it is one of ours
const DIAL = {
    966: 'السعودية', 20: 'مصر', 971: 'الإمارات', 965: 'الكويت', 974: 'قطر', 973: 'البحرين', 968: 'عُمان', 962: 'الأردن', 964: 'العراق',
    218: 'ليبيا', 249: 'السودان', 967: 'اليمن', 970: 'فلسطين', 961: 'لبنان', 963: 'سوريا', 212: 'المغرب', 213: 'الجزائر', 216: 'تونس'
};
function countryOfPhone(phone) {
    const raw = String(phone || '').replace(/[\s()-]/g, '');
    if (!/^(\+|00)/.test(raw)) return '';   // without its country code a number says nothing
    const d = raw.replace(/^(\+|00)/, '');
    return DIAL[d.slice(0, 3)] || DIAL[d.slice(0, 2)] || '';
}

module.exports = { LIST, countryName, countryOfPhone, mergeCounts, same: key };
