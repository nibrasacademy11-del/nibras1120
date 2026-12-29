// Words that are not accepted in the groups' conversations (29 Dec 2026): the app stores ask for a
// filter wherever people write to each other. Only plain insults and obscene words are here; a word
// that also has an ordinary meaning ("خوّل", "حيوان", "nickname") counts only inside an insult.
// The same word is caught with added marks, stretched letters, or spaces and dots between its letters.
const fold = (s) => String(s || '').toLowerCase().normalize('NFKC')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/[ىی]/g, 'ي').replace(/ئ/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/[گک]/g, 'ك');
const squeeze = (s) => s.replace(/(.)\1+/gu, '$1');
const clean = (s) => squeeze(fold(s));

// whole words
const WORDS = [
    'كس', 'كسم', 'كسمك', 'كسمكم', 'كسك', 'كسها', 'كسختك', 'كسخته', 'كسمه', 'كسمها',
    'عرص', 'معرص', 'معرصين', 'متناك', 'متناكه', 'متناكين', 'منيوك', 'منيوكه', 'منيك', 'منايك', 'ينيك', 'تنيك', 'انيك', 'هنيك', 'هنيكك', 'نيكك', 'انيكك', 'بينيك', 'اتناك', 'تتناك',
    'طيز', 'طيزك', 'طيزه', 'طيزها', 'زبي', 'زبك', 'زبري', 'زوبري', 'قحبه', 'قحاب', 'قحب', 'عاهره', 'مومس', 'ديوث', 'خنيث', 'شراميط', 'خولات', 'بضان', 'بضاني', 'سكس', 'سكسي', 'لبوتك',
    'cunt', 'whore', 'slut', 'porn', 'porno', 'nigger', 'nigga', 'faggot', 'dickhead', 'wanker', 'shit', 'shitty', 'bullshit', 'bitches', 'bitch', 'asshole', 'assholes', 'bastard', 'bastards', 'kosomak', 'kosomk', 'sharmota', 'sharmuta'
];
// the start of a word, whatever follows it
const STARTS = ['شرموط', 'fuck', 'motherfuck'];
// words that insult only together
const PHRASES = [
    'كس ام', 'كس اخت', 'كسم امك', 'يا كلب', 'يا كلاب', 'ابن الكلب', 'ابن كلب', 'بنت الكلب', 'بنت كلب', 'ولاد الكلب', 'اولاد الكلب', 'يا حمار', 'انت حمار', 'يا حيوان', 'يا حيوانات', 'يا زباله',
    'يا خول', 'انت خول', 'ابن الخول', 'ابن الوسخه', 'بنت الوسخه', 'يا وسخ', 'يا وسخه', 'ابن الحرام', 'ابن حرام', 'ولد الحرام', 'بنت الحرام', 'ابن الزنا', 'ابن اللبوه', 'يا لبوه', 'ابن المره',
    'كل خرا', 'كل خره', 'يا خرا', 'كل زق', 'يلعن ابوك', 'يلعن امك', 'يلعن دينك', 'يلعن دين', 'يلعن ابو', 'العن ابوك', 'العن امك', 'لعنه ابوك', 'امك عاهره', 'son of a bitch', 'suck my dick', 'piece of shit'
];
const FINE = ['نيك نيم'];

const words = new Set(WORDS.map(clean));
const starts = STARTS.map(clean);
const phrases = PHRASES.map((p) => ` ${clean(p)} `);
const fine = FINE.map(clean);
const LEET = { '@': 'a', '$': 's', '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's' };
const PREFIX = /^(?:وال|بال|فال|كال|لل|ال|يا|و|ف|ب|ل|ه)/;

const isBad = (w) => {
    if (words.has(w) || starts.some((s) => w.startsWith(s))) return true;
    // "والكلمة" is the word too; a very short rest is left alone ("بكس" is a box)
    const rest = w.replace(PREFIX, '');
    return rest !== w && [...rest].length >= 4 && (words.has(rest) || starts.some((s) => rest.startsWith(s)));
};

// true when the text holds one of them
function hasBadWords(text) {
    let t = fold(text).replace(/[a-z0-9@$]*[a-z][a-z0-9@$]*/g, (w) => w.replace(/[@$01345]/g, (c) => LEET[c]));
    t = squeeze(t).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    for (const f of fine) t = t.split(f).join(' ');
    if (!t) return false;
    const list = t.split(/\s+/);
    // letters written one by one: "ك س م"
    const joined = [];
    let run = '';
    for (const w of [...list, '']) {
        if ([...w].length === 1) { run += w; continue; }
        if ([...run].length > 2) joined.push(squeeze(run));
        run = '';
    }
    const line = ` ${list.join(' ')} `;
    return [...list, ...joined].some(isBad) || phrases.some((p) => line.includes(p));
}

module.exports = { hasBadWords };
