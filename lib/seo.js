// Pages that search engines and AI assistants can read without running JavaScript (24 Nov 2026).
// Every program has a clean address (/programs/<slug>, /en/programs/<slug>) that the server fills
// with the program's title, description, objectives, modules and a few questions and answers, plus
// structured data (schema.org JSON-LD) describing the course, the academy and the page's place.
// The page's own script still runs afterwards (prices, cart, WhatsApp button).

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SITE_URL = (process.env.SITE_URL || 'https://www.nibras-ac.com').replace(/\/$/, '');
const NAME = { ar: 'أكاديمية نبراس للتدريب والتأهيل المهني', en: 'Nibras Academy for Training & Professional Qualification' };
const TYPE = {
    ar: { course: 'دورة مهنية', diploma: 'دبلوم مهني', master: 'ماجستير مهني', phd: 'دكتوراه مهنية' },
    en: { course: 'Professional course', diploma: 'Professional diploma', master: 'Professional master\'s', phd: 'Professional doctorate' }
};

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// JSON inside <script>: "<" is written as \u003c so the text can never close the tag
const ldScript = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
const short = (s, n = 160) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trim()}…` : t; };

const programPath = (lang, slug) => `${lang === 'en' ? '/en' : ''}/programs/${encodeURIComponent(slug)}`;
const programUrl = (lang, slug) => SITE_URL + programPath(lang, slug);
const pick = (c, lang, field) => (lang === 'en' ? c[`${field}En`] || c[`${field}Ar`] : c[`${field}Ar`] || c[`${field}En`]);
const list = (c, lang, field) => { const v = lang === 'en' ? c[`${field}En`] : c[`${field}Ar`]; return (v && v.length ? v : c[`${field}${lang === 'en' ? 'Ar' : 'En'}`] || []).filter(Boolean); };
// The public site shows every price in US dollars (assets/js/script.js formatAmount), so the
// structured data says the same thing the visitor reads
const currencyCode = () => 'USD';
const finalPrice = (c) => Math.round((c.price || 0) * (100 - Math.min(Math.max(c.discountPercent || 0, 0), 90))) / 100;

function socialLinks() {
    try { return require('../assets/js/site-content').links.map((l) => l.url).filter((u) => /^https:\/\//.test(u)); } catch { return []; }
}

// The academy itself (on the home pages and inside every course)
function organization(lang = 'ar') {
    return {
        '@type': 'EducationalOrganization',
        '@id': `${SITE_URL}/#organization`,
        name: NAME[lang],
        alternateName: lang === 'en' ? NAME.ar : NAME.en,
        url: `${SITE_URL}/`,
        logo: `${SITE_URL}/assets/img/logo.png`,
        sameAs: socialLinks()
    };
}

// Questions and answers for one program, from its own data only (nothing invented)
function programFaq(c, lang) {
    const en = lang === 'en';
    const title = pick(c, lang, 'title');
    const out = [];
    if (c.duration) out.push([en ? `How long is ${title}?` : `ما مدة ${title}؟`, en ? `The program runs for ${c.duration}.` : `مدة البرنامج ${c.duration}.`]);
    out.push([en ? 'How is it studied?' : 'كيف تتم الدراسة؟', en ? 'Remotely, with live and recorded lectures, and a personal learner account to follow your progress.' : `${c.deliveryMethod || 'عن بُعد'}، بمحاضرات مباشرة ومسجلة، مع حساب متدرب خاص لمتابعة تقدمك.`]);
    out.push([en ? 'What certificate do I get?' : 'ما الشهادة التي أحصل عليها؟', en
        ? 'A digital certificate with its own verification number, which anyone can check on the academy\'s certificate verification page. It is issued once the program\'s requirements are met and the fees are paid in full.'
        : `${c.certificateType || 'شهادة مهنية معتمدة'} رقمية برقم تحقق إلكتروني، يمكن لأي جهة التأكد منها من صفحة التحقق من الشهادات. تصدر الشهادة بعد إتمام متطلبات البرنامج وسداد الرسوم كاملة.`]);
    const audience = list(c, lang, 'audience');
    if (audience.length) out.push([en ? 'Who is it for?' : 'لمن هذا البرنامج؟', audience.slice(0, 6).join(en ? '; ' : '، ') + (en ? '.' : '.')]);
    if (c.price > 0 && c.status === 'available') out.push([en ? 'How much does it cost?' : 'كم رسوم البرنامج؟', en ? `${finalPrice(c)} ${currencyCode(c.currency)}. Contact us for payment in installments.` : `${finalPrice(c)} ${currencyCode(c.currency)}. تواصل معنا للاستفسار عن التقسيط.`]);
    out.push([en ? 'How do I enroll?' : 'كيف أسجل في البرنامج؟', en
        ? 'Add the program to your cart and send the enrollment request, or message the academy on WhatsApp; an advisor follows up with you.'
        : 'أضف البرنامج إلى السلة وأرسل طلب التسجيل، أو راسل الأكاديمية على واتساب، وسيتواصل معك مستشار تعليمي.']);
    return out;
}

const faqLd = (faq) => ({ '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });

function programLd(c, lang) {
    const en = lang === 'en';
    const url = programUrl(lang, c.slug);
    const course = {
        '@type': 'Course',
        '@id': `${url}#course`,
        name: pick(c, lang, 'title'),
        description: short(pick(c, lang, 'description') || pick(c, lang, 'title'), 500),
        url,
        inLanguage: en ? 'en' : 'ar',
        educationalCredentialAwarded: c.certificateType || TYPE[lang][c.type],
        courseCode: c.slug,
        provider: { '@id': `${SITE_URL}/#organization` },
        hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online' }
    };
    const topics = list(c, lang, 'topics');
    if (topics.length) course.teaches = topics.slice(0, 20);
    if (c.price > 0 && c.status === 'available') {
        course.offers = { '@type': 'Offer', category: 'Paid', price: finalPrice(c), priceCurrency: currencyCode(c.currency), availability: 'https://schema.org/InStock', url };
    }
    const crumbs = {
        '@type': 'BreadcrumbList',
        itemListElement: [
            { '@type': 'ListItem', position: 1, name: en ? 'Home' : 'الرئيسية', item: en ? `${SITE_URL}/en/index.html` : `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: en ? 'Programs' : 'البرامج', item: `${SITE_URL}/pages/${lang}/programs.html` },
            { '@type': 'ListItem', position: 3, name: pick(c, lang, 'title'), item: url }
        ]
    };
    return { '@context': 'https://schema.org', '@graph': [organization(lang), course, crumbs, faqLd(programFaq(c, lang))] };
}

const templates = {};
function template(lang) {
    if (!templates[lang] || process.env.NODE_ENV !== 'production') {
        templates[lang] = fs.readFileSync(path.join(ROOT, 'pages', lang, 'program-detail.html'), 'utf8');
    }
    return templates[lang];
}

// Replaces the inside of the element with this id (the first one), keeping its opening tag
function fillId(html, id, inner) {
    const rx = new RegExp(`(<([a-z0-9]+)[^>]*\\bid="${id}"[^>]*>)[\\s\\S]*?(</\\2>)`);
    return html.replace(rx, (m, open, tag, close) => open + inner + close);
}

function renderProgram(c, lang) {
    const en = lang === 'en';
    const other = en ? 'ar' : 'en';
    const title = pick(c, lang, 'title');
    const seoTitle = pick(c, lang, 'seoTitle') || `${title} | ${en ? 'Nibras Academy' : 'أكاديمية نبراس'}`;
    const desc = short(pick(c, lang, 'seoDescription') || pick(c, lang, 'description') || `${TYPE[lang][c.type] || ''} ${title}`);
    const url = programUrl(lang, c.slug);
    let html = template(lang);

    // the head: one title, description and canonical per program, both languages linked
    const head = [
        `<base href="/pages/${lang}/" />`,
        `<link rel="alternate" hreflang="ar" href="${esc(programUrl('ar', c.slug))}" />`,
        `<link rel="alternate" hreflang="en" href="${esc(programUrl('en', c.slug))}" />`,
        `<link rel="alternate" hreflang="x-default" href="${esc(programUrl('ar', c.slug))}" />`,
        ldScript(programLd(c, lang))
    ].join('\n  ');
    html = html.replace(/<meta charset="UTF-8" \/>/, (m) => `${m}\n  ${head}`)
        .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(seoTitle)}</title>`)
        .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(desc)}" />`)
        .replace(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${esc(url)}" />`)
        .replace(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(seoTitle)}" />`)
        .replace(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(desc)}" />`)
        .replace(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${esc(url)}" />`)
        .replace(`href="/pages/${other}/program-detail.html" class="lang-switch-btn"`, `href="${esc(programPath(other, c.slug))}" class="lang-switch-btn"`);

    // the body, readable before any script runs
    const li = (items) => items.map((t) => `<li>${esc(t)}</li>`).join('');
    html = fillId(html, 'breadcrumbTitle', esc(title));
    html = fillId(html, 'progTitle', esc(title));
    html = fillId(html, 'progTypeBadge', esc(TYPE[lang][c.type] || ''));
    html = fillId(html, 'progDesc', esc(pick(c, lang, 'description') || ''));
    if (c.duration) html = fillId(html, 'progDuration', esc(c.duration));
    for (const [id, field] of [['progObjectives', 'objectives'], ['progTopics', 'topics'], ['progAudience', 'audience'], ['progOutcomes', 'outcomes']]) {
        html = fillId(html, id, li(list(c, lang, field)));
    }
    const faq = programFaq(c, lang);
    const faqHtml = `<!-- Questions -->
          <div id="faqSec" class="detail-section faq">
            <h3 style="margin-bottom: 15px"><i class="fas fa-circle-question"></i> ${en ? 'Questions and answers' : 'أسئلة شائعة'}</h3>
            ${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n            ')}
          </div>
          <div class="panel">`;
    html = html.replace('<div class="panel">', faqHtml);
    // the page's script reads the program from here (the address no longer has ?slug=)
    html = html.replace('<script src="/assets/js/site-content.js', `<script>window.__PROGRAM_SLUG = ${JSON.stringify(c.slug).replace(/</g, '\\u003c')};</script>\n  <script src="/assets/js/site-content.js`);
    return html;
}

// For AI assistants: what the academy is, its main pages and every program, in plain text
function llmsTxt(courses) {
    const by = (t) => courses.filter((c) => c.type === t);
    const line = (c) => `- [${c.titleAr}${c.titleEn ? ` (${c.titleEn})` : ''}](${programUrl('ar', c.slug)})${c.duration ? `: ${c.duration}` : ''}${c.descriptionAr ? `. ${short(c.descriptionAr, 140)}` : ''}`;
    const section = (t, ar, en) => (by(t).length ? `\n## ${ar} / ${en}\n\n${by(t).map(line).join('\n')}\n` : '');
    return `# ${NAME.ar} (${NAME.en})

> أكاديمية تدريب وتأهيل مهني عن بُعد: دورات مهنية ودبلومات وماجستير ودكتوراه مهنية، بمحاضرات مباشرة ومسجلة وشهادات رقمية لها رقم تحقق إلكتروني. Remote professional training: courses, diplomas, professional master's and doctorates, with live and recorded lectures and digital certificates that can be verified online.

## الصفحات الرئيسية / Main pages

- [الرئيسية](${SITE_URL}/) / [Home](${SITE_URL}/en/index.html)
- [عن نبراس](${SITE_URL}/pages/ar/about.html) / [About](${SITE_URL}/pages/en/about.html)
- [كل البرامج](${SITE_URL}/pages/ar/programs.html) / [All programs](${SITE_URL}/pages/en/programs.html)
- [حلول الشركات](${SITE_URL}/pages/ar/corporate.html) / [Corporate solutions](${SITE_URL}/pages/en/corporate.html)
- [التحقق من الشهادات](${SITE_URL}/pages/ar/verify.html) / [Verify a certificate](${SITE_URL}/pages/en/verify.html)
- [تواصل معنا](${SITE_URL}/pages/ar/contact.html) / [Contact](${SITE_URL}/pages/en/contact.html)
${section('course', 'الدورات المهنية', 'Professional courses')}${section('diploma', 'الدبلومات المهنية', 'Professional diplomas')}${section('master', 'الماجستير المهني', 'Professional master\'s')}${section('phd', 'الدكتوراه المهنية', 'Professional doctorates')}
Each program also has an English page: ${SITE_URL}/en/programs/<slug>
`;
}

module.exports = { SITE_URL, programPath, programUrl, renderProgram, llmsTxt, organization, ldScript, esc, _programFaq: programFaq, _programLd: programLd };
